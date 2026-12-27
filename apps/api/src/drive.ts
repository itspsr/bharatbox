import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { Pool, PoolClient } from 'pg';
import { accountTransaction } from './auth';
import { fileName } from './security';

type Database = Pool | PoolClient;
type Item = {
  id: string; owner_id: string; parent_id: string | null; name: string; kind: 'folder' | 'file';
  bytes: string; object_key: string | null; trashed_at: Date | null; revision: number; starred: boolean;
};
type Version = { id: string; object_key: string; bytes: string; created_at: Date };

export const fields = 'id, parent_id, name, kind, bytes, trashed_at, modified_at, starred, revision';
const pageSize = 100;
const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function parentId(value: unknown) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || !uuidPattern.test(value)) throw new BadRequestException('Invalid ID');
  return value.toLowerCase();
}

export function requiredId(value: unknown) {
  const id = parentId(value);
  if (!id) throw new BadRequestException('Invalid ID');
  return id;
}

async function itemPath(database: Database, owner: string, id: string) {
  const result = await database.query<Item>(
    `WITH RECURSIVE ancestry AS (
       SELECT * FROM drive_items WHERE owner_id = $1 AND id = $2
       UNION
       SELECT parent.* FROM drive_items parent JOIN ancestry child ON parent.id = child.parent_id
       WHERE parent.owner_id = $1
     )
     SELECT * FROM ancestry`,
    [owner, id],
  );
  return result.rows;
}

function visible(ancestors: Item[]) {
  return ancestors.some(item => item.parent_id === null) && ancestors.every(item => !item.trashed_at);
}

export async function liveItem(database: Database, owner: string, id: string): Promise<Item | null> {
  const ancestry = await itemPath(database, owner, id);
  return visible(ancestry) ? ancestry.find(item => item.id === id) ?? null : null;
}

export async function ensureFolder(database: Database, owner: string, parent: string | null) {
  if (parent && (await liveItem(database, owner, parent))?.kind !== 'folder') {
    throw new BadRequestException('Folder unavailable');
  }
}

export async function listItems(database: Database, owner: string, parent: string | null) {
  await ensureFolder(database, owner, parent);
  const result = await database.query(
    `SELECT ${fields} FROM drive_items WHERE owner_id = $1 AND parent_id IS NOT DISTINCT FROM $2::uuid
     AND trashed_at IS NULL ORDER BY lower(name), id`,
    [owner, parent],
  );
  return result.rows;
}

export async function checkAvailableName(database: Database, owner: string, parent: string | null, name: string, itemId?: string) {
  const duplicate = await database.query(
    `SELECT 1 FROM drive_items WHERE owner_id = $1 AND parent_id IS NOT DISTINCT FROM $2::uuid AND lower(name) = lower($3)
       AND trashed_at IS NULL AND id IS DISTINCT FROM $4::uuid
     UNION ALL
     SELECT 1 FROM upload_sessions WHERE owner_id = $1 AND parent_id IS NOT DISTINCT FROM $2::uuid AND lower(name) = lower($3)
       AND completed_item IS NULL AND target_item_id IS NULL`,
    [owner, parent, name, itemId ?? null],
  );
  if (duplicate.rowCount) throw new ConflictException('That name is already in use');
}

export function createFolder(db: Pool, owner: string, parent: string | null, name: string) {
  return accountTransaction(db, owner, async tx => {
    await ensureFolder(tx, owner, parent);
    await checkAvailableName(tx, owner, parent, name);
    const result = await tx.query(
      `INSERT INTO drive_items (owner_id, parent_id, name) VALUES ($1, $2, $3) RETURNING ${fields}`,
      [owner, parent, name],
    );
    return result.rows[0];
  });
}

async function destination(database: Database, owner: string, parent: string | null, id: string) {
  if (!parent) return;
  const ancestors = await itemPath(database, owner, parent);
  if (ancestors.some(item => item.id === id)) throw new ConflictException('Cannot place a folder inside itself');
  if (!visible(ancestors) || ancestors.find(item => item.id === parent)?.kind !== 'folder') {
    throw new BadRequestException('Folder unavailable');
  }
}

export function guardRevision(item:Item,expected:unknown){
  if(expected===undefined)return;
  if(typeof expected!=='number'||!Number.isSafeInteger(expected)||expected<1)throw new BadRequestException('Invalid Drive revision');
  if(item.revision!==expected)throw new ConflictException('Item changed. Refresh before trying again.');
}

export function changeItem(db: Pool, owner: string, id: string, body?: Record<string, unknown>) {
  if (body?.name === undefined && body?.parent === undefined && body?.starred === undefined) throw new BadRequestException('Provide a name, parent or star');
  if(body?.starred!==undefined&&typeof body.starred!=='boolean')throw new BadRequestException('Invalid star value');
  return accountTransaction(db, owner, async tx => {
    const item = await liveItem(tx, owner, id);
    if (!item) throw new NotFoundException('Item unavailable');
    guardRevision(item,body?.revision);
    const name = body?.name === undefined ? item.name : fileName(body.name);
    if (!name) throw new BadRequestException('Invalid name');
    const parent = body?.parent === undefined ? item.parent_id : parentId(body.parent);
    await destination(tx, owner, parent, id);
    await checkAvailableName(tx, owner, parent, name, id);
    const result = await tx.query(
      `UPDATE drive_items SET name = $3, parent_id = $4, starred=$5 WHERE owner_id = $1 AND id = $2 RETURNING ${fields}`,
      [owner, id, name, parent, body?.starred ?? item.starred],
    );
    return result.rows[0];
  });
}

export function trashItem(db: Pool, owner: string, id: string, expected?:unknown) {
  return accountTransaction(db, owner, async tx => {
    const item = await liveItem(tx, owner, id);
    if (!item) throw new NotFoundException('Item unavailable');
    guardRevision(item,expected);
    await tx.query('UPDATE drive_items SET trashed_at = now() WHERE owner_id = $1 AND id = $2', [owner, id]);
  });
}

export async function listTrash(db: Database, owner: string) {
  const result = await db.query(
    `SELECT ${fields} FROM drive_items WHERE owner_id = $1 AND trashed_at IS NOT NULL ORDER BY trashed_at DESC, id`,
    [owner],
  );
  return result.rows;
}

export function restoreItem(db: Pool, owner: string, id: string, suppliedParent: unknown,expected?:unknown) {
  return accountTransaction(db, owner, async tx => {
    const result = await tx.query<Item>(
      'SELECT * FROM drive_items WHERE owner_id = $1 AND id = $2 AND trashed_at IS NOT NULL', [owner, id],
    );
    const item = result.rows[0];
    if (!item) throw new NotFoundException('Trashed item unavailable');
    guardRevision(item,expected);
    const parent = suppliedParent === undefined ? item.parent_id : parentId(suppliedParent);
    await destination(tx, owner, parent, id);
    await checkAvailableName(tx, owner, parent, item.name, id);
    const restored = await tx.query(
      `UPDATE drive_items SET parent_id = $3, trashed_at = NULL WHERE owner_id = $1 AND id = $2 RETURNING ${fields}`,
      [owner, id, parent],
    );
    return restored.rows[0];
  });
}

export async function search(db: Database, owner: string, value: unknown, cursor: string | null) {
  const query = typeof value === 'string' ? value.normalize('NFC').trim() : '';
  if (!query || query.length > 200) throw new BadRequestException('Provide a search term up to 200 characters');
  const result = await db.query<Item>(
    `WITH RECURSIVE visible AS (
       SELECT ${fields} FROM drive_items WHERE owner_id = $1 AND parent_id IS NULL AND trashed_at IS NULL
       UNION ALL
       SELECT child.id, child.parent_id, child.name, child.kind, child.bytes, child.trashed_at, child.modified_at, child.starred, child.revision
       FROM drive_items child JOIN visible parent ON child.parent_id = parent.id
       WHERE child.owner_id = $1 AND child.trashed_at IS NULL
     )
     SELECT * FROM visible WHERE strpos(lower(name), lower($2)) > 0 AND ($3::uuid IS NULL OR id > $3)
     ORDER BY id LIMIT $4`,
    [owner, query, cursor, pageSize + 1],
  );
  const items = result.rows.slice(0, pageSize);
  return { items, nextCursor: result.rows.length > pageSize ? items[pageSize - 1].id : null };
}

async function liveFile(db: Database, owner: string, id: string) {
  const item = await liveItem(db, owner, id);
  if (item?.kind !== 'file') throw new NotFoundException('File unavailable');
  return item;
}

export async function listVersions(db: Database, owner: string, id: string) {
  const item = await liveFile(db, owner, id);
  const result = await db.query(
    `SELECT id, bytes, created_at, object_key = $3 AS current FROM drive_file_versions
     WHERE owner_id = $1 AND item_id = $2 ORDER BY created_at DESC, id DESC`,
    [owner, id, item.object_key],
  );
  return result.rows;
}

export async function findVersion(db: Database, owner: string, id: string, versionId: string) {
  const item = await liveFile(db, owner, id);
  const result = await db.query<Version>(
    'SELECT id, object_key, bytes, created_at FROM drive_file_versions WHERE owner_id = $1 AND item_id = $2 AND id = $3',
    [owner, id, versionId],
  );
  if (!result.rowCount) throw new NotFoundException('Version unavailable');
  return { item, version: result.rows[0] };
}

export function restoreVersion(db: Pool, owner: string, id: string, versionId: string) {
  return accountTransaction(db, owner, async tx => {
    const { version } = await findVersion(tx, owner, id, versionId);
    const result = await tx.query(
      `UPDATE drive_items SET object_key = $3, bytes = $4 WHERE owner_id = $1 AND id = $2 RETURNING ${fields}`,
      [owner, id, version.object_key, version.bytes],
    );
    return result.rows[0];
  });
}
