'use client';
import { useState } from 'react';
import { request } from './api';

type Tier = { tier: string; ram: string; visionModel: string; chatModel: string; expect: string };
type Settings = {
  enabled: boolean; ollamaUrl: string; visionModel: string; chatModel: string;
  taggingPaused: boolean; hardware?: Tier[];
};
type Progress = { total: number; done: number; failed: number; remaining: number; percent: number };
type SearchResult = { id: string; title: string; kind: string; tags: string[]; description: string };
type ChatReply = { enabled: boolean; answer: string; sources: { id: string; title: string; kind: string }[] };

const FALLBACK_TIERS: Tier[] = [
  { tier: 'Old laptop', ram: '4-8 GB, no GPU', visionModel: 'moondream', chatModel: 'llama3.2:3b', expect: 'Tagging runs slowly in the background (leave it overnight); chat answers take a while. BharatBox itself stays fast.' },
  { tier: 'Good PC', ram: '16 GB', visionModel: 'llava:7b', chatModel: 'llama3.1:8b', expect: 'Tagging finishes in hours; chat feels normal.' },
  { tier: 'GPU PC', ram: '16 GB+ with NVIDIA/Apple GPU', visionModel: 'llama3.2-vision', chatModel: 'llama3.1:8b', expect: 'Fast tagging and chat, best quality.' },
  { tier: 'Split setup (recommended)', ram: 'BharatBox on old laptop + Ollama on your main PC', visionModel: 'llava:7b', chatModel: 'llama3.1:8b', expect: 'Best of both: files stay on the old laptop, AI uses the strong PC over home Wi-Fi. Main PC must be on for AI features.' },
];

export function AiSettings() {
  const [settings, setSettings] = useState<Settings>();
  const [models, setModels] = useState<string[]>([]);
  const [progress, setProgress] = useState<Progress>();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>();
  const [question, setQuestion] = useState('');
  const [chat, setChat] = useState<ChatReply>();

  async function action(work: () => Promise<void>) {
    setBusy(true); setError('');
    try { await work(); } catch { setError('Could not update AI settings.'); } finally { setBusy(false); }
  }
  const load = async () => {
    setSettings(await request<Settings>('ai/settings'));
    const p = await request<{ progress: Progress }>('ai/tagging/progress');
    setProgress(p.progress);
  };
  const save = (patch: Partial<Settings>) => action(async () => {
    const next = { ...settings, ...patch } as Settings;
    setSettings(await request<Settings>('ai/settings', 'PUT', next));
    setMessage('AI settings saved.');
  });

  return <details className="panel rounded-xl p-4 my-4" onToggle={event => { if (event.currentTarget.open && !settings) void action(load); }}>
    <summary>Self-hosted AI (Ollama beta)</summary>
    <p>Run your own AI on your own server. Photo auto-tagging, smart search and chat with your files — nothing leaves your home network. Off by default; BharatBox works as before when AI is off.</p>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {!settings ? <p role="status">Loading AI settings…</p> : <>
      <label><input type="checkbox" checked={settings.enabled}
        onChange={e => void save({ enabled: e.target.checked })} /> Enable self-hosted AI</label>
      <label>Ollama address
        <input value={settings.ollamaUrl} maxLength={300}
          onChange={e => setSettings({ ...settings, ollamaUrl: e.target.value })}
          placeholder="http://localhost:11434" />
      </label>
      <button disabled={busy} onClick={() => void action(async () => {
        const result = await request<{ ok: boolean; models: string[]; error: string | null }>('ai/test', 'POST', { ollamaUrl: settings.ollamaUrl });
        setModels(result.models);
        setMessage(result.ok ? `Connected. Models found: ${result.models.join(', ') || 'none yet'}` : (result.error ?? 'Could not connect.'));
      })}>Test connection</button>
      <label>Vision model (photo tagging)
        {models.length
          ? <select value={settings.visionModel} onChange={e => setSettings({ ...settings, visionModel: e.target.value })}>
              {[...new Set([settings.visionModel, ...models])].map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          : <input value={settings.visionModel} maxLength={120} onChange={e => setSettings({ ...settings, visionModel: e.target.value })} />}
      </label>
      <label>Chat model
        {models.length
          ? <select value={settings.chatModel} onChange={e => setSettings({ ...settings, chatModel: e.target.value })}>
              {[...new Set([settings.chatModel, ...models])].map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          : <input value={settings.chatModel} maxLength={120} onChange={e => setSettings({ ...settings, chatModel: e.target.value })} />}
      </label>
      <button className="primary" disabled={busy} onClick={() => void save({})}>Save AI settings</button>

      <h4>Photo auto-tagging</h4>
      {progress && <p role="status">{progress.done} tagged · {progress.remaining} remaining · {progress.failed} failed ({progress.percent}%)
        <progress aria-label="Photo tagging progress" max={Math.max(1, progress.total)} value={progress.done + progress.failed} /></p>}
      <button disabled={busy || !settings.enabled} onClick={() => void action(async () => {
        const r = await request<{ queued: number; progress: Progress }>('ai/tagging/start', 'POST', {});
        setProgress(r.progress); setMessage('Tagging queued. It runs in the background, one photo at a time.');
      })}>Start tagging photos</button>
      <button disabled={busy} onClick={() => void action(async () => {
        const r = await request<{ taggingPaused: boolean; progress: Progress }>('ai/tagging/pause', 'POST', { paused: !settings.taggingPaused });
        setSettings({ ...settings, taggingPaused: r.taggingPaused }); setProgress(r.progress);
      })}>{settings.taggingPaused ? 'Resume tagging' : 'Pause tagging'}</button>
      <button disabled={busy} onClick={() => void action(load)}>Refresh progress</button>

      <h4>Smart search</h4>
      <form onSubmit={e => { e.preventDefault(); void action(async () => {
        const r = await request<{ results: SearchResult[] }>('ai/search?q=' + encodeURIComponent(query));
        setResults(r.results);
      }); }}>
        <label>Search tags, descriptions, notes and files
          <input value={query} maxLength={200} onChange={e => setQuery(e.target.value)} placeholder="goa beach" required /></label>
        <button disabled={busy}>Search</button>
      </form>
      {results && (results.length
        ? <ul>{results.map(r => <li key={r.kind + r.id}><strong>{r.title}</strong> · {r.kind}
            {r.tags.length ? ` · ${r.tags.join(', ')}` : ''}{r.description ? ` — ${r.description}` : ''}</li>)}</ul>
        : <p>No matches yet. Tag some photos first, or try another word.</p>)}

      <h4>Ask your files</h4>
      <form onSubmit={e => { e.preventDefault(); void action(async () => {
        setChat(await request<ChatReply>('ai/chat', 'POST', { question }));
      }); }}>
        <label>Question
          <input value={question} maxLength={1000} onChange={e => setQuestion(e.target.value)}
            placeholder="What is the notice period in my rent agreement?" required /></label>
        <button disabled={busy}>Ask</button>
      </form>
      {chat && <div><p>{chat.answer}</p>
        {chat.sources.length > 0 && <p>Sources: {chat.sources.map(s => s.title).join(', ')}</p>}</div>}

      <h4>Which hardware should run the AI?</h4>
      <table>
        <thead><tr><th>Setup</th><th>Hardware</th><th>Models to download</th><th>What to expect</th></tr></thead>
        <tbody>{(settings.hardware ?? FALLBACK_TIERS).map(t => <tr key={t.tier}>
          <td>{t.tier}</td><td>{t.ram}</td>
          <td><code>ollama pull {t.visionModel}</code><br /><code>ollama pull {t.chatModel}</code></td>
          <td>{t.expect}</td></tr>)}</tbody>
      </table>
      <h4>Setup steps</h4>
      <ol>
        <li>Install Ollama from ollama.com on the machine that will run the AI.</li>
        <li>Download the models for your hardware from the table above.</li>
        <li>Split setup only: on the main PC set <code>OLLAMA_HOST=0.0.0.0</code> and restart Ollama, so BharatBox can reach it over home Wi-Fi.</li>
        <li>Here, enter the Ollama address (same machine: <code>http://localhost:11434</code>; split setup: <code>http://&lt;pc-ip&gt;:11434</code>), tap Test connection, pick the models, save, then enable.</li>
        <li>Start photo tagging and leave it running in the background. Keep a separate second backup — BharatBox is beta.</li>
      </ol>
    </>}
  </details>;
}
