import {
  BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, Post, Req,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiBody, ApiCookieAuth } from '@nestjs/swagger';
import { ECDH, createECDH, createHash } from 'node:crypto';
import { lookup } from 'node:dns';
import { readFileSync } from 'node:fs';
import { request } from 'node:https';
import type { Request } from 'express';
import ipaddr from 'ipaddr.js';
import webPush from 'web-push';
import { accountTransaction } from './auth';
import { account, cookie, db } from './request-auth';

const maxSubscriptions = 20;
const deliveryConcurrency = 4;
const deliveryTimeoutMs = 12_000;
const endpointField = { type: 'string', format: 'uri', maxLength: 2048, writeOnly: true };
const endpointSchema = { type: 'object', properties: { endpoint: endpointField }, required: ['endpoint'] };

type Subscription = { endpoint: string; p256dh: string; auth_secret: string };
type Vapid = { publicKey: string; privateKey: string; subject: string };

let configuration: Vapid | null | undefined;

function canonicalKey(value: unknown, length: number) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,87}$/.test(value)) return null;
  const decoded = Buffer.from(value, 'base64url');
  return decoded.length === length && decoded.toString('base64url') === value ? decoded : null;
}

function contactSubject(subject: string) {
  return /^mailto:[^\s@?#]+@[^\s@?#.]+(?:\.[^\s@?#.]+)+$/.test(subject);
}

function vapidConfig() {
  if (configuration !== undefined) return configuration;
  const subject = process.env.VAPID_SUBJECT;
  if (!subject) return configuration = null;
  if (!contactSubject(subject)) throw new Error('VAPID_SUBJECT must be a mailto contact address');

  let keyPair: { publicKey?: unknown; privateKey?: unknown };
  try {
    keyPair = process.env.VAPID_KEYS_FILE
      ? JSON.parse(readFileSync(process.env.VAPID_KEYS_FILE, 'utf8'))
      : { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
    const secret = canonicalKey(keyPair.privateKey, 32);
    const publicPoint = canonicalKey(keyPair.publicKey, 65);
    if (!secret || !publicPoint) throw new Error('Missing key');
    const key = createECDH('prime256v1');
    key.setPrivateKey(secret);
    if (!key.getPublicKey().equals(publicPoint)) throw new Error('Invalid key pair');
    return configuration = { subject, privateKey: secret.toString('base64url'), publicKey: publicPoint.toString('base64url') };
  } catch {
    throw new Error('Web Push keys are unavailable or invalid');
  }
}

export function validatePushEndpoint(value: unknown) {
  if (typeof value !== 'string' || value.length > 2048 || /[\x00-\x20\x7f\\#]/u.test(value)) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const path = url.pathname;
  const host = url.hostname;
  if (host === 'fcm.googleapis.com' && /^\/fcm\/send\/[A-Za-z0-9_.~:-]+$/.test(path) && !url.search) return url.href;
  if (host === 'updates.push.services.mozilla.com' && /^\/wpush\/v[12]\/[A-Za-z0-9_.~-]+$/.test(path) && !url.search) return url.href;
  if (host === 'web.push.apple.com' && /^\/[A-Za-z0-9_.~-]+$/.test(path) && !url.search) return url.href;
  if (/^[a-z0-9-]+\.notify\.windows\.com$/.test(host) && path === '/w/' &&
      url.searchParams.getAll('token').length === 1 && [...url.searchParams.keys()].length === 1 && url.searchParams.get('token')) return url.href;
  return null;
}

export function isPublicPushAddress(address: string) {
  return ipaddr.isValid(address) && ipaddr.process(address).range() === 'unicast';
}

function requireEndpoint(value: unknown) {
  const endpoint = validatePushEndpoint(value);
  if (!endpoint) throw new BadRequestException('Unsupported browser push endpoint');
  return endpoint;
}

function validateKeys(value: unknown) {
  if (!value || typeof value !== 'object') throw new BadRequestException('Invalid push keys');
  const keys = value as { p256dh?: unknown; auth?: unknown };
  const point = canonicalKey(keys.p256dh, 65);
  const key = canonicalKey(keys.auth, 16);
  if (!point || point[0] !== 4 || !key) throw new BadRequestException('Invalid push keys');
  try {
    ECDH.convertKey(point, 'prime256v1');
  } catch {
    throw new BadRequestException('Invalid push keys');
  }
  return { point: point.toString('base64url'), key: key.toString('base64url') };
}

const encryptedPayload = JSON.stringify({ type: 'reminder' });
async function providerStatus(subscription: Subscription, vapid: Vapid, topic: string | undefined) {
  const checked = validatePushEndpoint(subscription.endpoint);
  if (!checked) return 410;
  const destination = new URL(checked);
  const pushDetails = webPush.generateRequestDetails(
    { endpoint: checked, keys: { p256dh: subscription.p256dh, auth: subscription.auth_secret } },
    encryptedPayload,
    { TTL: 3600, urgency: 'normal', vapidDetails: vapid, ...(topic ? { topic } : {}) },
  );
  return new Promise<number>((resolve, reject) => {
    const connection = request(destination, {
      agent: false,
      method: pushDetails.method,
      headers: pushDetails.headers,
      signal: AbortSignal.timeout(deliveryTimeoutMs),
      lookup: (hostname, options, callback) => {
        lookup(hostname, { ...options, all: true }, (error, addresses) => {
          if (error) return callback(error, '', 0);
          const accepted = addresses.filter(answer => isPublicPushAddress(answer.address));
          if (!accepted.length) return callback(new Error('Public push destination unavailable'), '', 0);
          if (options.all) return callback(null, accepted, accepted[0].family);
          return callback(null, accepted[0].address, accepted[0].family);
        });
      },
    }, response => {
      response.once('error', () => reject(new Error('Push provider connection failed')));
      response.once('end', () => resolve(response.statusCode ?? 503));
      response.resume();
    });
    connection.once('error', () => reject(new Error('Push provider connection failed')));
    connection.end(pushDetails.body);
  });
}

export async function sendReminderPush(ownerId: string, occurrenceId?: string) {
  const vapid = vapidConfig();
  if (!vapid) return 0;
  const { rows } = await db.query<Subscription>(
    'SELECT endpoint, p256dh, auth_secret FROM push_subscriptions WHERE owner_id = $1 ORDER BY updated_at DESC LIMIT $2',
    [ownerId, maxSubscriptions],
  );
  const topic = occurrenceId ? createHash('sha256').update(occurrenceId).digest('base64url').slice(0, 32) : undefined;
  let delivered = 0;
  let temporaryFailure = false;
  for (let offset = 0; offset < rows.length; offset += deliveryConcurrency) {
    const group = rows.slice(offset, offset + deliveryConcurrency);
    const responses = await Promise.allSettled(group.map(subscription => providerStatus(subscription, vapid, topic)));
    for (const [index, response] of responses.entries()) {
      if (response.status === 'rejected' || response.value === 429 || response.value >= 500) {
        temporaryFailure = true;
      } else if (response.value >= 200 && response.value < 300) {
        delivered++;
      } else if (response.value === 404 || response.value === 410) {
        const subscription = group[index];
        await db.query('DELETE FROM push_subscriptions WHERE owner_id = $1 AND endpoint = $2 AND p256dh = $3 AND auth_secret = $4',
          [ownerId, subscription.endpoint, subscription.p256dh, subscription.auth_secret]);
      }
    }
  }
  if (temporaryFailure) throw new Error('A push provider did not accept delivery');
  return delivered;
}

@Controller('push')
@ApiCookieAuth(cookie)
export class PushController {
  @Get('config')
  async config(@Req() req: Request) {
    await account(req);
    return { publicKey: vapidConfig()?.publicKey ?? null };
  }

  @Post('subscriptions/status')
  @ApiBody({ schema: endpointSchema })
  @HttpCode(200)
  async status(@Req() req: Request, @Body() body: Record<string, unknown>) {
    const { id } = await account(req);
    const endpoint = requireEndpoint(body?.endpoint);
    const result = await db.query('SELECT 1 FROM push_subscriptions WHERE owner_id = $1 AND endpoint = $2', [id, endpoint]);
    return { enabled: !!result.rowCount && !!vapidConfig() };
  }

  @Post('subscriptions')
  @HttpCode(204)
  @ApiBody({ schema: {
    ...endpointSchema, required: ['endpoint', 'keys'], properties: {
      ...endpointSchema.properties, keys: {
        type: 'object', required: ['p256dh', 'auth'],
        properties: { p256dh: { type: 'string', writeOnly: true }, auth: { type: 'string', writeOnly: true } },
      },
    },
  } })
  async upsert(@Req() req: Request, @Body() body: Record<string, unknown>) {
    const { id } = await account(req);
    const endpoint = requireEndpoint(body?.endpoint);
    const { point, key } = validateKeys(body?.keys);
    if (!vapidConfig()) throw new ServiceUnavailableException('Browser push is unavailable');
    await accountTransaction(db, id, async connection => {
      const owned = await connection.query<{ has_endpoint: boolean; count: number }>(
        `SELECT COALESCE(bool_or(endpoint = $2), false) AS has_endpoint, count(*)::int AS count
         FROM push_subscriptions WHERE owner_id = $1`, [id, endpoint],
      );
      if (!owned.rows[0].has_endpoint && owned.rows[0].count >= maxSubscriptions) {
        throw new ConflictException('Remove an existing browser subscription before adding another');
      }
      const result = await connection.query(
        `INSERT INTO push_subscriptions (endpoint, owner_id, p256dh, auth_secret) VALUES ($1, $2, $3, $4)
         ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth_secret = EXCLUDED.auth_secret, updated_at = now()
         WHERE push_subscriptions.owner_id = EXCLUDED.owner_id`, [endpoint, id, point, key],
      );
      if (!result.rowCount) throw new ConflictException('Reset browser notifications before enabling them for this account');
    });
  }

  @Delete('subscriptions')
  @HttpCode(204)
  @ApiBody({ schema: endpointSchema })
  async remove(@Req() req: Request, @Body() body: Record<string, unknown>) {
    const { id } = await account(req);
    const endpoint = requireEndpoint(body?.endpoint);
    await db.query('DELETE FROM push_subscriptions WHERE owner_id = $1 AND endpoint = $2', [id, endpoint]);
  }
}
