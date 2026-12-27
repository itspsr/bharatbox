import { request } from './api';

export type Folder = { id: string; name: string };
export type Item = Folder & {
  kind: 'folder' | 'file';
  modified_at?: string | null;
  starred?: boolean;
  revision?: number;
  bytes: string;
  parent_id: string | null;
};
export type SearchPage = { items: Item[]; nextCursor: string | null };

export function loadItems(parent?: string) {
  return request<Item[]>('drive/items' + (parent ? '?parent=' + encodeURIComponent(parent) : ''));
}

export function searchItems(query: string, after?: string) {
  const params = new URLSearchParams({ q: query });
  if (after) params.set('after', after);
  return request<SearchPage>('drive/search?' + params);
}

export function driveItemPath(item: Item) {
  return 'drive/items/' + encodeURIComponent(item.id);
}

export function driveFilePath(item: Item) {
  return 'drive/files/' + encodeURIComponent(item.id);
}
