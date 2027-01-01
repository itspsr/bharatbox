// BharatBox self-hosted AI (Ollama on the user's own server).
// Privacy: talks only to the user-configured Ollama URL (their own machine /
// home network). AI off or unreachable => every route fails soft and the
// rest of BharatBox works exactly as before. Beta feature.
import { BadRequestException, Body, Controller, Get, HttpCode, Post, Put, Query, Req } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiOperation } from '@nestjs/swagger';
import type { Request } from 'express';
import type { Pool } from 'pg';
import { account, cookie, db } from './request-auth';

const BLOCKED_HOSTS = new Set(['169.254.169.254', 'metadata.google.internal']);

export function isHomeNetworkHost(hostname: string): boolean {
  return rebuildHomeHost(hostname) !== null;
}

// Canonical reconstruction of an allowed home-network host. The returned
// string is built ONLY from constants and validated numbers (IP octets /
// IPv6 groups parsed to integers, .local labels rebuilt from validated
// character codes) — never from the raw user-supplied hostname — so the
// fetch target cannot be smuggled past validation by encoding tricks.
export function rebuildHomeHost(hostname: string): string | null {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost') return 'localhost';
  if (host === '::1') return '[::1]';
  if (BLOCKED_HOSTS.has(host)) return null;
  // mDNS name: strict DNS labels ending in .local, rebuilt from char codes.
  if (/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.local$/.test(host)) {
    return host.split('.').map(label =>
      String.fromCharCode(...[...label].map(c => c.charCodeAt(0)))).join('.');
  }
  // IPv6 ULA / link-local literal only (contains ':'), so a public hostname
  // like "fcevil.example" can never slip through. Groups are parsed to
  // integers and re-rendered in canonical hex.
  if (host.includes(':')) {
    if (host.includes('%')) return null; // no zone ids
    const halves = host.split('::');
    if (halves.length > 2) return null;
    const parse = (s: string) => s === '' ? [] : s.split(':').map(g =>
      /^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN);
    const left = parse(halves[0]);
    const right = halves.length === 2 ? parse(halves[1]) : [];
    const groups = halves.length === 2
      ? [...left, ...Array(8 - left.length - right.length).fill(0), ...right]
      : left;
    if (groups.length !== 8 || groups.some(n => !Number.isInteger(n) || n < 0 || n > 0xffff)) return null;
    const first = groups[0];
    const isUla = (first & 0xfe00) === 0xfc00;
    const isLinkLocal = (first & 0xffc0) === 0xfe80;
    if (!isUla && !isLinkLocal) return null;
    return `[${groups.map(n => n.toString(16)).join(':')}]`;
  }
  // IPv4: octets parsed to integers, private/home ranges only, rebuilt
  // from those integers.
  const rawParts = host.split('.');
  if (rawParts.length !== 4 || rawParts.some(p => !/^\d{1,3}$/.test(p))) return null;
  const parts = rawParts.map(p => parseInt(p, 10));
  if (parts.some(n => n > 255)) return null;
  const [a, b, c, d] = parts;
  const home = a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || // Tailscale CGNAT
    (a === 169 && b === 254 && !(c === 169 && d === 254));
  return home ? `${a}.${b}.${c}.${d}` : null;
}

export type AiSettings = {
  enabled: boolean; ollamaUrl: string; visionModel: string; chatModel: string; taggingPaused: boolean;
};
export const AI_DEFAULTS: AiSettings = {
  enabled: false, ollamaUrl: 'http://localhost:11434',
  visionModel: 'moondream', chatModel: 'llama3.2:3b', taggingPaused: false,
};

export function validateOllamaUrl(raw: unknown): { ok: true; url: string } | { ok: false; error: string } {
  let url: URL;
  try { url = new URL(String(raw ?? '').trim()); } catch { return { ok: false, error: 'Enter a valid URL, e.g. http://localhost:11434' }; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { ok: false, error: 'Only http:// or https:// URLs are allowed' };
  if (url.username || url.password) return { ok: false, error: 'Remove the username/password from the URL' };
  // Self-hosted only: Ollama must be on this machine or the home network
  // (localhost, private LAN, Tailscale, or a .local name). Public addresses
  // are refused so BharatBox can never be pointed at someone else's server.
  const host = rebuildHomeHost(url.hostname);
  if (host === null) {
    return { ok: false, error: 'Use your own Ollama address on this machine or home network, e.g. http://localhost:11434 or http://192.168.1.10:11434' };
  }
  // Rebuild the origin from constants + validated numbers only: protocol
  // is a fixed literal, host is the canonical reconstruction above, port
  // is a parsed integer. No raw user input reaches the fetch target.
  const protocol = url.protocol === 'https:' ? 'https' : 'http';
  const port = url.port === '' ? null : parseInt(url.port, 10);
  if (port !== null && (!Number.isInteger(port) || port < 1 || port > 65535)) {
    return { ok: false, error: 'Enter a valid port, e.g. http://localhost:11434' };
  }
  return { ok: true, url: port === null ? `${protocol}://${host}` : `${protocol}://${host}:${port}` };
}

type FetchOpts = { method?: string; body?: unknown; timeoutMs?: number; fetchImpl?: typeof fetch };
const OLLAMA_PATHS = new Set(['/api/tags', '/api/generate']);
async function ollamaFetch(baseUrl: string, path: string, { method = 'GET', body, timeoutMs = 600000, fetchImpl = fetch }: FetchOpts = {}) {
  // Defence in depth: re-validate at the fetch site and only ever call the
  // two fixed Ollama endpoints. The address is the user's own Ollama on
  // their home network (validateOllamaUrl refuses public hosts), and
  // redirects are refused so a home address cannot bounce us elsewhere.
  const v = validateOllamaUrl(baseUrl);
  if (!v.ok || !OLLAMA_PATHS.has(path)) throw new Error('Ollama address not allowed');
  const fixedPath = path === '/api/tags' ? '/api/tags' : '/api/generate';
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    // Stream generate replies: on an old laptop a photo tag can take
    // minutes, and a non-streamed reply sends no headers until it is done,
    // which Node's fetch kills at its own headers timeout.
    const payload = fixedPath === '/api/generate' && body && typeof body === 'object'
      ? { ...(body as Record<string, unknown>), stream: true } : body;
    // v.url is rebuilt from constants + validated numbers in
    // validateOllamaUrl (home-network host only); fixed path; no redirects.
    const res = await fetchImpl(`${v.url}${fixedPath}`, {
      method, signal: ctl.signal, redirect: 'error',
      headers: payload ? { 'content-type': 'application/json' } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
    });
    if (!res.ok) throw new Error(`Ollama replied ${res.status}`);
    if (fixedPath !== '/api/generate') return await res.json() as Record<string, unknown>;
    const text = await res.text();
    let response = '';
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      try { response += String((JSON.parse(line) as { response?: string }).response ?? ''); } catch { /* partial line */ }
    }
    return { response };
  } finally { clearTimeout(timer); }
}

export async function testConnection(baseUrl: unknown, opts: FetchOpts = {}) {
  const v = validateOllamaUrl(baseUrl);
  if (!v.ok) return { ok: false, error: v.error, models: [] as string[] };
  try {
    const data = await ollamaFetch(v.url, '/api/tags', { timeoutMs: 8000, ...opts });
    const models = ((data.models as { name?: string }[] | undefined) ?? []).map(m => m.name).filter((n): n is string => Boolean(n));
    return { ok: true, models, error: models.length ? null : 'Connected, but no model downloaded yet. Run: ollama pull llama3.2:3b' };
  } catch {
    return { ok: false, models: [] as string[], error: 'Could not reach Ollama. Is it running? Check the address and that OLLAMA_HOST allows this device.' };
  }
}

// Plain description only: small vision models (moondream) describe well but
// echo/garble JSON and structured formats, verified against a real Ollama
// run. Tags are derived from the description words in parseTagReply.
const TAG_PROMPT = 'What is in this photo? Describe the place, activity, objects, people count (never names) and mood in one or two plain sentences.';

const cleanTags = (raw: unknown[]) => [...new Set(raw.map(t => String(t).toLowerCase().trim().replace(/[^a-z0-9 -]/g, '').slice(0, 32))
  .filter(t => t && t.length <= 24 && !t.includes('short lowercase') && !t.includes('up to 8') && !t.includes('separated by')))].slice(0, 8);

export function parseTagReply(text: unknown) {
  const raw = String(text ?? '').trim();
  if (!raw) return { tags: [] as string[], description: '' };
  // Preferred two-line format.
  const desc = raw.match(/description:\s*(.+)/i)?.[1]?.trim();
  const tagLine = raw.match(/tags:\s*(.+)/i)?.[1]?.trim();
  if (desc || tagLine) {
    return {
      tags: cleanTags((tagLine ?? '').split(',')),
      description: (desc ?? '').includes('one plain sentence') ? '' : (desc ?? '').slice(0, 300),
    };
  }
  // JSON from larger vision models.
  const match = raw.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const parsed = JSON.parse(match[0]) as { tags?: unknown[]; description?: unknown };
      const description = String(parsed.description ?? '').slice(0, 300);
      return { tags: cleanTags(parsed.tags ?? []), description: description.includes('one plain sentence') ? '' : description };
    } catch { /* fall through */ }
  }
  // Plain description only: keep it, derive simple keyword tags.
  const stop = new Set('the a an and or of on in at with is are was were this that it its to from by for as be has have had'.split(' '));
  const words = [...new Set(raw.toLowerCase().match(/[a-z]{3,}/g) ?? [])].filter(w => !stop.has(w));
  return { tags: cleanTags(words), description: raw.slice(0, 300) };
}

// imageBase64: preview bytes. Vision model required (llava / moondream / llama3.2-vision).
export async function tagPhoto(baseUrl: string, model: string, imageBase64: string, opts: FetchOpts = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const data = await ollamaFetch(baseUrl, '/api/generate', {
      method: 'POST', ...opts,
      body: { model, prompt: TAG_PROMPT, images: [imageBase64], stream: false, options: { temperature: 0.2, num_predict: 120 } },
    });
    const parsed = parseTagReply(data.response);
    if (parsed.description) return parsed; // small models sometimes reply empty; retry once
  }
  return { tags: [] as string[], description: '' };
}

export type AiDoc = { id: string; title: string; kind: string; text: string };

// Keyword retrieval over the user's own notes/files text, then grounded chat.
// Returns answer + sources actually used; never invents a source.
export function retrieveChunks(question: string, docs: AiDoc[], limit = 5) {
  const terms = [...new Set(String(question).toLowerCase().match(/[a-z0-9]{3,}/g) ?? [])];
  return docs
    .map(doc => {
      const hay = `${doc.title} ${doc.text}`.toLowerCase();
      const score = terms.reduce((s, t) => s + (hay.includes(t) ? 1 : 0), 0);
      return { ...doc, score };
    })
    .filter(d => d.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export async function chatWithSources(baseUrl: string, model: string, question: string, docs: AiDoc[], opts: FetchOpts = {}) {
  const sources = retrieveChunks(question, docs);
  if (!sources.length) return { answer: 'I could not find anything about that in your files or notes.', sources: [] as { id: string; title: string; kind: string }[] };
  const context = sources.map((s, i) => `[${i + 1}] ${s.title}\n${s.text.slice(0, 2000)}`).join('\n\n');
  const prompt = `You are answering from the user's own notes below. Answer the question directly in one or two sentences using ONLY these sources, and cite like [1]. Only if the sources truly do not contain the answer, say "I could not find that in your files."\n\n${context}\n\nQuestion: ${question}\nAnswer:`;
  const data = await ollamaFetch(baseUrl, '/api/generate', {
    method: 'POST', ...opts,
    body: { model, prompt, stream: false, options: { temperature: 0.2 } },
  });
  return { answer: String(data.response ?? '').trim(), sources: sources.map(({ id, title, kind }) => ({ id, title, kind })) };
}

export type AiSearchItem = { id: string; title: string; kind: string; tags?: string[]; description?: string; text?: string };

// Smart search: rank items by tag/description/title/note-text match.
export function smartSearch<T extends AiSearchItem>(query: string, items: T[], limit = 50) {
  const terms = [...new Set(String(query).toLowerCase().match(/[a-z0-9]{2,}/g) ?? [])];
  if (!terms.length) return [];
  return items
    .map(item => {
      const fields = [
        { text: (item.tags ?? []).join(' '), weight: 3 },
        { text: item.description ?? '', weight: 2 },
        { text: item.title ?? '', weight: 2 },
        { text: item.text ?? '', weight: 1 },
      ];
      const score = fields.reduce((s, f) => s + f.weight * terms.filter(t => f.text.toLowerCase().includes(t)).length, 0);
      return { ...item, score };
    })
    .filter(i => i.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export const HARDWARE_TIERS = [
  { tier: 'Old laptop', ram: '4-8 GB, no GPU', visionModel: 'moondream', chatModel: 'llama3.2:3b', expect: 'Tagging runs slowly in the background (leave it overnight); chat answers take a while. BharatBox itself stays fast.' },
  { tier: 'Good PC', ram: '16 GB', visionModel: 'llava:7b', chatModel: 'llama3.1:8b', expect: 'Tagging finishes in hours; chat feels normal.' },
  { tier: 'GPU PC', ram: '16 GB+ with NVIDIA/Apple GPU', visionModel: 'llama3.2-vision', chatModel: 'llama3.1:8b', expect: 'Fast tagging and chat, best quality.' },
  { tier: 'Split setup (recommended)', ram: 'BharatBox on old laptop + Ollama on your main PC', visionModel: 'llava:7b', chatModel: 'llama3.1:8b', expect: 'Best of both: files stay on the old laptop, AI uses the strong PC over home Wi-Fi. Main PC must be on for AI features.' },
];

// ---- database helpers ----

export async function aiSettings(database: Pool, owner: string): Promise<AiSettings> {
  const row = (await database.query(
    'SELECT enabled, ollama_url AS "ollamaUrl", vision_model AS "visionModel", chat_model AS "chatModel", tagging_paused AS "taggingPaused" FROM ai_settings WHERE owner_id=$1',
    [owner],
  )).rows[0] as AiSettings | undefined;
  return row ?? { ...AI_DEFAULTS };
}

function modelName(value: unknown, fallback: string) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name) return fallback;
  if (name.length > 120 || /[\u0000-\u001f\u007f\s]/.test(name)) throw new BadRequestException('Invalid model name');
  return name;
}

export async function saveAiSettings(database: Pool, owner: string, body: Record<string, unknown>): Promise<AiSettings> {
  const current = await aiSettings(database, owner);
  const next: AiSettings = {
    enabled: typeof body?.enabled === 'boolean' ? body.enabled : current.enabled,
    ollamaUrl: current.ollamaUrl,
    visionModel: modelName(body?.visionModel, current.visionModel),
    chatModel: modelName(body?.chatModel, current.chatModel),
    taggingPaused: typeof body?.taggingPaused === 'boolean' ? body.taggingPaused : current.taggingPaused,
  };
  if (body?.ollamaUrl !== undefined) {
    const v = validateOllamaUrl(body.ollamaUrl);
    if (!v.ok) throw new BadRequestException(v.error);
    next.ollamaUrl = v.url;
  }
  await database.query(
    `INSERT INTO ai_settings(owner_id,enabled,ollama_url,vision_model,chat_model,tagging_paused)
     VALUES($1,$2,$3,$4,$5,$6)
     ON CONFLICT(owner_id) DO UPDATE SET enabled=$2,ollama_url=$3,vision_model=$4,chat_model=$5,tagging_paused=$6,updated_at=now()`,
    [owner, next.enabled, next.ollamaUrl, next.visionModel, next.chatModel, next.taggingPaused],
  );
  return next;
}

export async function taggingProgress(database: Pool, owner: string) {
  const row = (await database.query(
    `SELECT count(*) FILTER (WHERE status='done')::int AS done,
            count(*) FILTER (WHERE status='failed')::int AS failed,
            count(*) FILTER (WHERE status IN ('pending','running'))::int AS remaining,
            count(*)::int AS total
     FROM ai_tag_jobs WHERE owner_id=$1`, [owner],
  )).rows[0] as { done: number; failed: number; remaining: number; total: number };
  const percent = row.total ? Math.round(((row.done + row.failed) / row.total) * 100) : 100;
  return { ...row, percent };
}

// Queue every photo that has a preview derivative and is not tagged yet.
export async function startTagging(database: Pool, owner: string) {
  const settings = await aiSettings(database, owner);
  if (!settings.enabled) return { enabled: false, queued: 0, progress: await taggingProgress(database, owner) };
  await saveAiSettings(database, owner, { taggingPaused: false });
  const result = await database.query(
    `INSERT INTO ai_tag_jobs(owner_id,item_id)
     SELECT d.owner_id, i.id FROM photo_derivatives d
     JOIN drive_items i ON i.owner_id=d.owner_id AND i.object_key=d.object_key
     WHERE d.owner_id=$1
     ON CONFLICT(owner_id,item_id) DO UPDATE SET status='pending',attempts=0,error=NULL,updated_at=now()
       WHERE ai_tag_jobs.status='failed'`,
    [owner],
  );
  return { enabled: true, queued: result.rowCount ?? 0, progress: await taggingProgress(database, owner) };
}

// One photo at a time (old hardware). Called by the worker's ai-tagging
// queue; failures are recorded, never fatal. Returns true if a job ran.
export async function processNextAiTagJob(
  database: Pool,
  tag: (settings: AiSettings, imageBase64: string) => Promise<{ tags: string[]; description: string }> =
    (settings, image) => tagPhoto(settings.ollamaUrl, settings.visionModel, image),
): Promise<boolean> {
  const claimed = (await database.query(
    `UPDATE ai_tag_jobs j SET status='running',attempts=j.attempts+1,updated_at=now()
     FROM ai_settings s
     WHERE s.owner_id=j.owner_id AND s.enabled AND NOT s.tagging_paused
       AND (j.owner_id,j.item_id) = (
         SELECT j2.owner_id,j2.item_id FROM ai_tag_jobs j2
         JOIN ai_settings s2 ON s2.owner_id=j2.owner_id AND s2.enabled AND NOT s2.tagging_paused
         WHERE j2.status='pending' ORDER BY j2.updated_at LIMIT 1 FOR UPDATE OF j2 SKIP LOCKED)
     RETURNING j.owner_id AS owner, j.item_id AS item`,
  )).rows[0] as { owner: string; item: string } | undefined;
  if (!claimed) return false;
  try {
    const settings = await aiSettings(database, claimed.owner);
    const photo = (await database.query(
      `SELECT d.small FROM photo_derivatives d
       JOIN drive_items i ON i.owner_id=d.owner_id AND i.object_key=d.object_key
       WHERE d.owner_id=$1 AND i.id=$2`, [claimed.owner, claimed.item],
    )).rows[0] as { small: Buffer } | undefined;
    if (!photo) throw new Error('Photo preview unavailable');
    const { tags, description } = await tag(settings, photo.small.toString('base64'));
    await database.query('DELETE FROM ai_photo_tags WHERE owner_id=$1 AND item_id=$2', [claimed.owner, claimed.item]);
    for (const tagName of tags) {
      await database.query(
        'INSERT INTO ai_photo_tags(owner_id,item_id,tag,description,model) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
        [claimed.owner, claimed.item, tagName, description, settings.visionModel],
      );
    }
    if (!tags.length && description) {
      await database.query(
        "INSERT INTO ai_photo_tags(owner_id,item_id,tag,description,model) VALUES($1,$2,'untagged',$3,$4) ON CONFLICT DO NOTHING",
        [claimed.owner, claimed.item, description, settings.visionModel],
      );
    }
    await database.query("UPDATE ai_tag_jobs SET status='done',error=NULL,updated_at=now() WHERE owner_id=$1 AND item_id=$2", [claimed.owner, claimed.item]);
  } catch (error) {
    await database.query(
      "UPDATE ai_tag_jobs SET status='failed',error=$3,updated_at=now() WHERE owner_id=$1 AND item_id=$2",
      [claimed.owner, claimed.item, error instanceof Error ? error.message.slice(0, 300) : 'Tagging failed'],
    );
  }
  return true;
}

async function searchItems(database: Pool, owner: string): Promise<AiSearchItem[]> {
  const [photos, notes, files] = await Promise.all([
    database.query(
      `SELECT i.id, i.name AS title, array_agg(t.tag) AS tags, max(t.description) AS description
       FROM ai_photo_tags t JOIN drive_items i ON i.owner_id=t.owner_id AND i.id=t.item_id
       WHERE t.owner_id=$1 GROUP BY i.id, i.name`, [owner]),
    database.query(
      'SELECT id, title, tags, search_text AS text FROM notes WHERE owner_id=$1 AND deleted_at IS NULL LIMIT 500', [owner]),
    database.query(
      "SELECT id, name AS title FROM drive_items WHERE owner_id=$1 AND kind='file' LIMIT 1000", [owner]),
  ]);
  return [
    ...photos.rows.map(r => ({ id: r.id, title: r.title, kind: 'photo', tags: r.tags ?? [], description: r.description ?? '' })),
    ...notes.rows.map(r => ({ id: r.id, title: r.title, kind: 'note', tags: r.tags ?? [], text: r.text ?? '' })),
    ...files.rows.map(r => ({ id: r.id, title: r.title, kind: 'file' })),
  ];
}

async function chatDocs(database: Pool, owner: string): Promise<AiDoc[]> {
  const [notes, photos, files] = await Promise.all([
    database.query('SELECT id,title,search_text AS text FROM notes WHERE owner_id=$1 AND deleted_at IS NULL LIMIT 500', [owner]),
    database.query(
      `SELECT i.id, i.name AS title, string_agg(t.tag, ' ') || ' ' || max(t.description) AS text
       FROM ai_photo_tags t JOIN drive_items i ON i.owner_id=t.owner_id AND i.id=t.item_id
       WHERE t.owner_id=$1 GROUP BY i.id, i.name`, [owner]),
    database.query("SELECT id,name AS title FROM drive_items WHERE owner_id=$1 AND kind='file' LIMIT 1000", [owner]),
  ]);
  return [
    ...notes.rows.map(r => ({ id: r.id, title: r.title, kind: 'note', text: r.text ?? '' })),
    ...photos.rows.map(r => ({ id: r.id, title: r.title, kind: 'photo', text: r.text ?? '' })),
    ...files.rows.map(r => ({ id: r.id, title: r.title, kind: 'file', text: r.title })),
  ];
}

@Controller('ai')
@ApiCookieAuth(cookie)
export class AiController {
  @Get('settings')
  @ApiOperation({ summary: 'Self-hosted AI (Ollama) settings; off by default' })
  async settings(@Req() req: Request) {
    const { id } = await account(req);
    return { ...(await aiSettings(db, id)), hardware: HARDWARE_TIERS };
  }

  @Put('settings')
  @ApiBody({ schema: { type: 'object', properties: {
    enabled: { type: 'boolean' }, ollamaUrl: { type: 'string', maxLength: 300 },
    visionModel: { type: 'string', maxLength: 120 }, chatModel: { type: 'string', maxLength: 120 },
    taggingPaused: { type: 'boolean' },
  } } })
  async saveSettings(@Req() req: Request, @Body() body: Record<string, unknown>) {
    const { id } = await account(req);
    return saveAiSettings(db, id, body ?? {});
  }

  @Post('test')
  @HttpCode(200)
  @ApiOperation({ summary: 'Test the Ollama connection and list downloaded models' })
  async test(@Req() req: Request, @Body() body: Record<string, unknown>) {
    const { id } = await account(req);
    const settings = await aiSettings(db, id);
    return testConnection(body?.ollamaUrl ?? settings.ollamaUrl);
  }

  @Post('tagging/start')
  @HttpCode(200)
  async taggingStart(@Req() req: Request) {
    const { id } = await account(req);
    return startTagging(db, id);
  }

  @Post('tagging/pause')
  @HttpCode(200)
  async taggingPause(@Req() req: Request, @Body() body: Record<string, unknown>) {
    const { id } = await account(req);
    const settings = await saveAiSettings(db, id, { taggingPaused: body?.paused !== false });
    return { taggingPaused: settings.taggingPaused, progress: await taggingProgress(db, id) };
  }

  @Get('tagging/progress')
  async progress(@Req() req: Request) {
    const { id } = await account(req);
    const settings = await aiSettings(db, id);
    return { enabled: settings.enabled, taggingPaused: settings.taggingPaused, progress: await taggingProgress(db, id) };
  }

  @Get('search')
  @ApiOperation({ summary: 'Smart search over AI photo tags, descriptions, notes and file names' })
  async search(@Req() req: Request, @Query('q') value?: string) {
    const { id } = await account(req);
    const term = typeof value === 'string' ? value.normalize('NFC').trim() : '';
    if (!term || term.length > 200) throw new BadRequestException('Enter a search term up to 200 characters.');
    const settings = await aiSettings(db, id);
    const results = smartSearch(term, await searchItems(db, id))
      .map(({ id: itemId, title, kind, tags, description, score }) => ({ id: itemId, title, kind, tags: tags ?? [], description: description ?? '', score }));
    return { enabled: settings.enabled, results };
  }

  @Post('chat')
  @HttpCode(200)
  @ApiBody({ schema: { type: 'object', required: ['question'], properties: { question: { type: 'string', maxLength: 1000 } } } })
  @ApiOperation({ summary: 'Ask your own files and notes; answers cite the sources used' })
  async chat(@Req() req: Request, @Body() body: Record<string, unknown>) {
    const { id } = await account(req);
    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    if (!question || question.length > 1000) throw new BadRequestException('Enter a question up to 1000 characters.');
    const settings = await aiSettings(db, id);
    if (!settings.enabled) return { enabled: false, answer: 'Self-hosted AI is off. Turn it on in Settings → AI.', sources: [] };
    try {
      return { enabled: true, ...(await chatWithSources(settings.ollamaUrl, settings.chatModel, question, await chatDocs(db, id))) };
    } catch {
      return { enabled: true, answer: 'Could not reach your Ollama server. Check that it is running and the address in Settings → AI is right.', sources: [] };
    }
  }
}
