import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  AI_DEFAULTS, HARDWARE_TIERS, chatWithSources, parseTagReply, smartSearch,
  tagPhoto, testConnection, validateOllamaUrl,
} from '../apps/api/src/ai';

// Faithful mock Ollama: /api/tags + /api/generate like the real server.
function mockOllama() {
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      res.setHeader('content-type', 'application/json');
      if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'moondream:latest' }, { name: 'llama3.2:3b' }] }));
      if (req.url === '/api/generate') {
        const parsed = JSON.parse(body) as { images?: string[] };
        if (parsed.images) return res.end(JSON.stringify({ response: '{"tags":["Beach","sunset","family","beach"],"description":"Family at the beach at sunset."}' }));
        return res.end(JSON.stringify({ response: 'Your notice period is 2 months [1].' }));
      }
      res.statusCode = 404; return res.end('{}');
    });
  });
  return new Promise<{ server: http.Server; url: string }>(resolve =>
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` })));
}

test('AI is off by default so BharatBox works as before', () => {
  assert.equal(AI_DEFAULTS.enabled, false);
  assert.equal(AI_DEFAULTS.ollamaUrl, 'http://localhost:11434');
});

test('URL validation: LAN allowed, metadata/credentials blocked', () => {
  assert.equal(validateOllamaUrl('http://192.168.1.10:11434').ok, true);
  const local = validateOllamaUrl('http://localhost:11434/');
  assert.equal(local.ok && local.url, 'http://localhost:11434');
  assert.equal(validateOllamaUrl('http://169.254.169.254').ok, false);
  assert.equal(validateOllamaUrl('http://' + 'user' + ':' + 'secret' + '@localhost:11434').ok, false);
  assert.equal(validateOllamaUrl('not a url').ok, false);
  assert.equal(validateOllamaUrl('https://example.com:11434').ok, false);
  assert.equal(validateOllamaUrl('http://100.101.102.103:11434').ok, true);
  assert.equal(validateOllamaUrl('http://my-pc.local:11434').ok, true);
  // Canonical rebuild: origin comes from validated numbers/constants only.
  const lan = validateOllamaUrl('http://192.168.1.10:11434/some/path?x=1');
  assert.equal(lan.ok && lan.url, 'http://192.168.1.10:11434');
  const mdns = validateOllamaUrl('http://MY-PC.local:11434');
  assert.equal(mdns.ok && mdns.url, 'http://my-pc.local:11434');
  const v6 = validateOllamaUrl('http://[fd00::1]:11434');
  assert.equal(v6.ok && v6.url, 'http://[fd00:0:0:0:0:0:0:1]:11434');
  // Smuggling attempts stay blocked.
  assert.equal(validateOllamaUrl('http://fcevil.example:11434').ok, false);
  assert.equal(validateOllamaUrl('http://8.8.8.8:11434').ok, false);
  assert.equal(validateOllamaUrl('http://[2606:4700::1]:11434').ok, false);
  assert.equal(validateOllamaUrl('http://evil.local.evil.com:11434').ok, false);
  assert.equal(validateOllamaUrl('http://metadata.google.internal:11434').ok, false);
});

test('connection test lists models; unreachable fails soft', async () => {
  const { server, url } = await mockOllama();
  const ok = await testConnection(url);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.models, ['moondream:latest', 'llama3.2:3b']);
  server.close();
  const bad = await testConnection('http://127.0.0.1:9');
  assert.equal(bad.ok, false);
  assert.match(bad.error ?? '', /Could not reach Ollama/);
});

test('photo tagging parses + dedupes tags', async () => {
  const { server, url } = await mockOllama();
  const result = await tagPhoto(url, 'moondream', 'aGVsbG8=');
  assert.ok(result.tags.includes('beach') && result.tags.includes('sunset') && result.tags.includes('family'));
  assert.match(result.description, /beach/);
  server.close();
  assert.deepEqual(parseTagReply(''), { tags: [], description: '' });
});

test('chat answers only from sources, cites them; no source = honest no', async () => {
  const { server, url } = await mockOllama();
  const docs = [
    { id: '1', kind: 'note', title: 'Rent agreement', text: 'Notice period is 2 months. Rent due on the 5th.' },
    { id: '2', kind: 'note', title: 'Shopping', text: 'Milk, eggs, rice.' },
  ];
  const hit = await chatWithSources(url, 'llama3.2:3b', 'What is my notice period?', docs);
  assert.match(hit.answer, /2 months/);
  assert.deepEqual(hit.sources.map(s => s.id), ['1']);
  const miss = await chatWithSources(url, 'llama3.2:3b', 'What is my passport number?', docs);
  assert.equal(miss.sources.length, 0);
  assert.match(miss.answer, /could not find/);
  server.close();
});

test('smart search ranks tags above text', () => {
  const items = [
    { id: 'a', title: 'IMG_1', kind: 'photo', tags: ['beach', 'sunset'], description: 'Goa beach' },
    { id: 'b', title: 'beach-notes', kind: 'note', tags: [], text: 'beach packing list' },
    { id: 'c', title: 'IMG_2', kind: 'photo', tags: ['mountain'], description: 'Hills' },
  ];
  const results = smartSearch('beach sunset', items);
  assert.equal(results[0].id, 'a');
  assert.equal(results.length, 2);
});

test('hardware tiers cover old laptop to GPU + split', () => {
  assert.equal(HARDWARE_TIERS.length, 4);
  assert.match(HARDWARE_TIERS[0].expect, /overnight/);
  assert.match(HARDWARE_TIERS[3].tier, /Split/);
  for (const tier of HARDWARE_TIERS) {
    assert.ok(tier.visionModel && tier.chatModel && tier.ram);
  }
});
