const encoder = new TextEncoder();
const magic = encoder.encode('BBV1');
export const vaultLimit = 32 * 1024 * 1024;
export const envelopeLimit = vaultLimit + 2048;

function random(bytes: number) {
  return crypto.getRandomValues(new Uint8Array(bytes));
}

export function newRecoveryKey() {
  return 'BBK1-' + btoa(String.fromCharCode(...random(32)));
}

async function recoveryKey(text: string) {
  if (!/^BBK1-[A-Za-z0-9+/]{43}=$/.test(text)) throw new Error('Invalid recovery key');
  return aes(Uint8Array.from(atob(text.slice(5)), c => c.charCodeAt(0)));
}

function aes(bytes: BufferSource) {
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function passwordKey(password: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

function cipher(iv: Uint8Array<ArrayBuffer>, additionalData: Uint8Array<ArrayBuffer>) {
  return { name: 'AES-GCM', iv, additionalData };
}

function validName(name: string) {
  return name && name !== '.' && name !== '..' && !/[\\/]/.test(name) &&
    !Array.from(name).some(c => c.charCodeAt(0) < 32) && encoder.encode(name).length <= 1024;
}

// Fixed header: magic, salt, three 96-bit IVs, two authenticated wraps of a random data key.
// The payload authenticates the entire header, including the unused recovery or password wrap.
export async function seal(file: File, password: string, recovery: string) {
  if (file.size > vaultLimit || !validName(file.name) || password.length < 12) throw new Error('Invalid vault input');
  const key = random(32);
  const prefix = new Uint8Array([...magic, ...random(52)]);
  const wrap = async (k: CryptoKey, start: number) =>
    crypto.subtle.encrypt(cipher(prefix.slice(start, start + 12), prefix), k, key);
  const backup = await wrap(await recoveryKey(recovery), 32);
  const primary = await wrap(await passwordKey(password, prefix.slice(4, 20)), 20);
  const header = new Uint8Array(await new Blob([prefix, primary, backup]).arrayBuffer());
  const payload = await new Blob([file.name, new Uint8Array(1), file]).arrayBuffer();
  const encrypted = await crypto.subtle.encrypt(cipher(prefix.slice(44), header), await aes(key), payload);
  return new File([header, encrypted], crypto.randomUUID() + '.bbvault', { type: 'application/octet-stream' });
}

export async function unseal(data: Blob, credential: { password: string } | { recovery: string }) {
  if (data.size > envelopeLimit || data.size < 170) throw new Error('Invalid envelope');
  const bytes = new Uint8Array(await data.arrayBuffer());
  if (!magic.every((b, i) => bytes[i] === b)) throw new Error('Unsupported envelope');
  const backup = 'recovery' in credential;
  const wrapping = backup ? await recoveryKey(credential.recovery)
    : await passwordKey(credential.password, bytes.slice(4, 20));
  const key = await crypto.subtle.decrypt(cipher(backup ? bytes.slice(32, 44) : bytes.slice(20, 32), bytes.slice(0, 56)),
    wrapping, backup ? bytes.slice(104, 152) : bytes.slice(56, 104));
  const raw = new Uint8Array(await crypto.subtle.decrypt(cipher(bytes.slice(44, 56), bytes.slice(0, 152)),
    await aes(key), bytes.subarray(152)));
  const separator = raw.indexOf(0);
  if (separator < 1 || separator > 1024) throw new Error('Invalid name');
  const name = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(raw.subarray(0, separator));
  if (!validName(name)) throw new Error('Invalid name');
  return new File([raw.subarray(separator + 1)], name, { type: 'application/octet-stream' });
}
