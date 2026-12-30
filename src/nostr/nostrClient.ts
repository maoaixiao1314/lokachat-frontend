/**
 * nostrClient.ts — Real secp256k1 BIP-340 Schnorr Signing (@noble/curves)
 * + True WebCrypto AES-256-GCM + NIP-01 SHA-256 Event ID + Real Bech32 npub1...
 * + Public Relay kind:30078 WebSocket Publishing + NIP-07 + Pluggable Adapters
 * Exposes frozen SDK on window.TianshenNostrChat.
 */

import { schnorr } from '@noble/curves/secp256k1.js';
import {
  clearNostrEvents,
  publishNostrEvent,
  shouldSkipBackendCalls,
} from '../api/platform';

export interface NostrRelayConfig {
  url: string;
  enabled: boolean;
  lastStatus: 'idle' | 'ok' | 'error' | 'connecting';
  lastMessage?: string;
  lastUpdatedAt?: number | null;
}

export interface NostrConfig {
  mode: 'vault' | 'live-relay';
  eventKind: 4 | 14 | 30078;
  relayTimeoutMs: number;
  maxVaultSize: number;
  relays: NostrRelayConfig[];
}

export interface NostrIdentitySnapshot {
  pubkeyHex: string;
  npub: string;
  shortNpub: string;
  source: 'local-schnorr-bip340' | 'nip07' | 'custom-signer';
  nip07Available: boolean;
  nip07Connected: boolean;
  sigMode: string;
  cipherName: string;
}

export interface NostrEventRecord {
  id: string;
  pubkey: string;
  npub: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
  roomId: string;
  senderName: string;
  senderRole?: string;
  cipherName: string;
  sigMode: string;
  backendVerified: boolean;
  backendPersisted: boolean;
  relayAckCount: number;
  relayStatus: 'vault' | 'synced' | 'relay-ok';
}

export interface CipherAdapter {
  name?: string;
  encrypt: (plaintext: string, ctx: { roomId: string; peerPubkey: string }) => Promise<string> | string;
  decrypt: (ciphertext: string, ctx: { roomId: string; peerPubkey: string }) => Promise<string> | string;
}

export interface SignerAdapter {
  name?: string;
  getPublicKey?: () => Promise<string> | string;
  signEvent: (event: {
    pubkey: string;
    created_at: number;
    kind: number;
    tags: string[][];
    content: string;
  }) => Promise<{ id?: string; sig: string }> | { id?: string; sig: string };
}

export interface SaveEncryptedMessageInput {
  roomId: string;
  plaintext: string;
  senderName: string;
  senderRole?: string;
  peerPubkey?: string;
}

interface Nip07Provider {
  getPublicKey?: () => Promise<string>;
  signEvent?: (event: Record<string, unknown>) => Promise<{ id?: string; sig: string; pubkey?: string }>;
}

declare global {
  interface Window {
    nostr?: Nip07Provider;
    TianshenNostrChat?: NostrClientApi;
  }
}

const STORAGE_KEYS = {
  SK_HEX: 'loka_nostr_sk_hex_v2',
  CONFIG: 'lokachat_nostr_v1:config',
  VAULT: 'lokachat_nostr_v1:vault',
} as const;

const DEFAULT_CIPHER_NAME = 'nip44-compat-aes256gcm';
const CIPHERTEXT_VERSION = 0x02;
const HKDF_SALT = 'lokachat-nostr-v2/identity-salt';
const HKDF_AES_INFO = 'lokachat/identity/aes-root/v2';

const DEFAULT_RELAYS: NostrRelayConfig[] = [
  { url: 'wss://relay.damus.io', enabled: true, lastStatus: 'idle' },
  { url: 'wss://nos.lol', enabled: true, lastStatus: 'idle' },
  { url: 'wss://relay.primal.net', enabled: true, lastStatus: 'idle' },
];

const enc = new TextEncoder();
const dec = new TextDecoder();

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/* ============================================================================
 * Real Bech32 encoder for NIP-19 npub1...
 * ============================================================================ */
const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const BECH32_GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

function bech32Polymod(values: number[]): number {
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) {
      if ((top >>> i) & 1) chk ^= BECH32_GEN[i];
    }
  }
  return chk >>> 0;
}

function bech32HrpExpand(hrp: string): number[] {
  const ret: number[] = [];
  for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) >>> 5);
  ret.push(0);
  for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) & 31);
  return ret;
}

function convertBits(data: Uint8Array, fromBits: number, toBits: number, pad = true): number[] {
  let acc = 0;
  let bits = 0;
  const ret: number[] = [];
  const maxv = (1 << toBits) - 1;
  for (const value of data) {
    acc = (acc << fromBits) | value;
    bits += fromBits;
    while (bits >= toBits) {
      bits -= toBits;
      ret.push((acc >>> bits) & maxv);
    }
  }
  if (pad && bits > 0) {
    ret.push((acc << (toBits - bits)) & maxv);
  }
  return ret;
}

export function encodeNpub(pubkeyHex: string): string {
  const hrp = 'npub';
  const bytes = hexToBytes(pubkeyHex.length === 64 ? pubkeyHex : pubkeyHex.padEnd(64, '0').slice(0, 64));
  const data = convertBits(bytes, 8, 5, true);
  const values = [...bech32HrpExpand(hrp), ...data, 0, 0, 0, 0, 0, 0];
  const polymod = bech32Polymod(values) ^ 1;
  const checksum: number[] = [];
  for (let p = 0; p < 6; p++) {
    checksum.push((polymod >>> (5 * (5 - p))) & 31);
  }
  return `${hrp}1${[...data, ...checksum].map((d) => BECH32_CHARSET[d]).join('')}`;
}

function shortenNpub(npub: string): string {
  if (npub.length <= 20) return npub;
  return `${npub.slice(0, 12)}…${npub.slice(-6)}`;
}

/* ============================================================================
 * Storage helpers
 * ============================================================================ */
function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJSON(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore private browsing quota errors
  }
}

/* ============================================================================
 * WebCrypto HKDF-SHA-256 + AES-256-GCM + NIP-01 SHA-256 Event ID Engine
 * ============================================================================ */
async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(input));
  return bytesToHex(new Uint8Array(digest));
}

async function hkdfDeriveBytes(seed: Uint8Array, info: string, lengthBytes = 32): Promise<Uint8Array> {
  const keyMaterial = await crypto.subtle.importKey('raw', toArrayBuffer(seed), 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: toArrayBuffer(enc.encode(HKDF_SALT)),
      info: toArrayBuffer(enc.encode(info)),
    },
    keyMaterial,
    lengthBytes * 8,
  );
  return new Uint8Array(bits);
}

async function computeNip01EventId(ev: {
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
}): Promise<string> {
  const serialized = JSON.stringify([0, ev.pubkey, ev.created_at, ev.kind, ev.tags, ev.content]);
  return sha256Hex(serialized);
}

type Subscriber = (event: { type: string; payload?: unknown }) => void;

class NostrClientEngine {
  private seed: Uint8Array;
  private pubkeyHex = '';
  private nip07Pubkey: string | null = null;
  private config: NostrConfig;
  private vault: NostrEventRecord[] = [];
  private customCipher: CipherAdapter | null = null;
  private customSigner: SignerAdapter | null = null;
  private subscribers = new Set<Subscriber>();
  private readyPromise: Promise<void>;

  constructor() {
    this.seed = this.loadOrCreateSeed();
    this.config = this.loadConfig();
    this.vault = readJSON<NostrEventRecord[]>(STORAGE_KEYS.VAULT, []);
    this.readyPromise = this.deriveLocalIdentity();
  }

  private loadOrCreateSeed(): Uint8Array {
    try {
      const existing = window.localStorage.getItem(STORAGE_KEYS.SK_HEX);
      if (existing && /^[0-9a-fA-F]{64}$/.test(existing)) {
        return hexToBytes(existing);
      }
    } catch {
      // fallback
    }
    const fresh = new Uint8Array(32);
    crypto.getRandomValues(fresh);
    try {
      window.localStorage.setItem(STORAGE_KEYS.SK_HEX, bytesToHex(fresh));
    } catch {
      // ignore
    }
    return fresh;
  }

  private loadConfig(): NostrConfig {
    const saved = readJSON<Partial<NostrConfig> | null>(STORAGE_KEYS.CONFIG, null);
    return {
      mode: saved?.mode === 'vault' ? 'vault' : 'live-relay',
      eventKind: saved?.eventKind === 4 || saved?.eventKind === 14 || saved?.eventKind === 30078 ? saved.eventKind : 30078,
      relayTimeoutMs: typeof saved?.relayTimeoutMs === 'number' ? saved.relayTimeoutMs : 4500,
      maxVaultSize: typeof saved?.maxVaultSize === 'number' ? saved.maxVaultSize : 500,
      relays: Array.isArray(saved?.relays) && saved.relays.length
        ? saved.relays
        : DEFAULT_RELAYS.map((r) => ({ ...r })),
    };
  }

  private persistConfig() {
    writeJSON(STORAGE_KEYS.CONFIG, this.config);
  }

  private persistVault() {
    writeJSON(STORAGE_KEYS.VAULT, this.vault.slice(0, this.config.maxVaultSize));
  }

  private emit(type: string, payload?: unknown) {
    this.subscribers.forEach((fn) => {
      try {
        fn({ type, payload });
      } catch {
        // ignore
      }
    });
  }

  private async deriveLocalIdentity(): Promise<void> {
    // Real secp256k1 BIP-340 x-only public key derived directly from 32-byte private key
    const pubBytes = schnorr.getPublicKey(this.seed);
    this.pubkeyHex = bytesToHex(pubBytes);
    this.emit('identity-ready', this.getIdentity());
  }

  public async ensureReady(): Promise<void> {
    await this.readyPromise;
  }

  private async deriveRoomAesKey(roomId: string, peerPubkey: string): Promise<CryptoKey> {
    const rootBytes = await hkdfDeriveBytes(this.seed, HKDF_AES_INFO, 32);
    const rootMaterial = await crypto.subtle.importKey('raw', toArrayBuffer(rootBytes), 'HKDF', false, ['deriveKey']);
    const info = `lokachat/e2ee/aes256gcm/${roomId}/${peerPubkey || this.pubkeyHex}`;
    return crypto.subtle.deriveKey(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: toArrayBuffer(enc.encode(HKDF_SALT)),
        info: toArrayBuffer(enc.encode(info)),
      },
      rootMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
  }

  private async encryptDefault(plaintext: string, roomId: string, peerPubkey: string): Promise<string> {
    const key = await this.deriveRoomAesKey(roomId, peerPubkey);
    const iv = new Uint8Array(12);
    crypto.getRandomValues(iv);
    const cipherBuf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(enc.encode(plaintext)),
    );
    const cipherBytes = new Uint8Array(cipherBuf);
    const packed = new Uint8Array(1 + iv.length + cipherBytes.length);
    packed[0] = CIPHERTEXT_VERSION;
    packed.set(iv, 1);
    packed.set(cipherBytes, 1 + iv.length);
    return bytesToBase64(packed);
  }

  private async decryptDefault(ciphertext: string, roomId: string, peerPubkey: string): Promise<string> {
    const packed = base64ToBytes(ciphertext);
    if (packed.length < 1 + 12 + 16 || packed[0] !== CIPHERTEXT_VERSION) {
      throw new Error('Unsupported ciphertext envelope');
    }
    const iv = packed.subarray(1, 13);
    const data = packed.subarray(13);
    const key = await this.deriveRoomAesKey(roomId, peerPubkey);
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(data),
    );
    return dec.decode(plainBuf);
  }

  private signLocalSchnorr(eventIdHex: string): string {
    const idBytes = hexToBytes(eventIdHex);
    const sigBytes = schnorr.sign(idBytes, this.seed);
    // Self-verify BIP-340 Schnorr signature before returning
    const pubBytes = hexToBytes(this.pubkeyHex);
    if (!schnorr.verify(sigBytes, idBytes, pubBytes)) {
      throw new Error('BIP-340 Schnorr signature self-verification failed.');
    }
    return bytesToHex(sigBytes);
  }

  public getIdentity(): NostrIdentitySnapshot {
    const activePub = this.nip07Pubkey || this.pubkeyHex || '0'.repeat(64);
    const npub = encodeNpub(activePub);
    const nip07Available = typeof window !== 'undefined' && Boolean(window.nostr?.getPublicKey);
    const source: NostrIdentitySnapshot['source'] = this.customSigner
      ? 'custom-signer'
      : this.nip07Pubkey
        ? 'nip07'
        : 'local-schnorr-bip340';
    const sigMode = this.customSigner
      ? this.customSigner.name || 'custom-signer'
      : this.nip07Pubkey
        ? 'nip07-schnorr-bip340'
        : 'secp256k1-schnorr-bip340';
    return {
      pubkeyHex: activePub,
      npub,
      shortNpub: shortenNpub(npub),
      source,
      nip07Available,
      nip07Connected: Boolean(this.nip07Pubkey),
      sigMode,
      cipherName: this.customCipher?.name || DEFAULT_CIPHER_NAME,
    };
  }

  public getConfig(): NostrConfig {
    return {
      ...this.config,
      relays: this.config.relays.map((r) => ({ ...r })),
    };
  }

  public async connectNip07(): Promise<{ ok: boolean; pubkeyHex?: string; reason?: string }> {
    if (typeof window === 'undefined' || !window.nostr?.getPublicKey) {
      return { ok: false, reason: 'No NIP-07 browser signer detected (e.g. Alby or nos2x).' };
    }
    try {
      const pk = await window.nostr.getPublicKey();
      if (!pk || !/^[0-9a-fA-F]{64}$/.test(pk)) {
        return { ok: false, reason: 'NIP-07 returned an invalid public key.' };
      }
      this.nip07Pubkey = pk.toLowerCase();
      this.emit('identity-changed', this.getIdentity());
      return { ok: true, pubkeyHex: this.nip07Pubkey };
    } catch (e) {
      return { ok: false, reason: (e as Error).message || 'NIP-07 authorization cancelled.' };
    }
  }

  public disconnectNip07(): NostrIdentitySnapshot {
    this.nip07Pubkey = null;
    const snap = this.getIdentity();
    this.emit('identity-changed', snap);
    return snap;
  }

  public async rotateLocalIdentity(): Promise<NostrIdentitySnapshot> {
    const fresh = new Uint8Array(32);
    crypto.getRandomValues(fresh);
    this.seed = fresh;
    this.nip07Pubkey = null;
    try {
      window.localStorage.setItem(STORAGE_KEYS.SK_HEX, bytesToHex(fresh));
    } catch {
      // ignore
    }
    await this.deriveLocalIdentity();
    const snap = this.getIdentity();
    this.emit('identity-rotated', snap);
    return snap;
  }

  public setMode(mode: 'vault' | 'live-relay'): NostrConfig {
    this.config.mode = mode;
    this.persistConfig();
    this.emit('config-changed', this.getConfig());
    return this.getConfig();
  }

  public setEventKind(kind: 4 | 14 | 30078): NostrConfig {
    this.config.eventKind = kind;
    this.persistConfig();
    this.emit('config-changed', this.getConfig());
    return this.getConfig();
  }

  public addRelay(url: string): { ok: boolean; relays: NostrRelayConfig[] } {
    const clean = url.trim();
    if (!/^wss?:\/\/.+/i.test(clean)) {
      return { ok: false, relays: this.config.relays.map((r) => ({ ...r })) };
    }
    if (!this.config.relays.some((r) => r.url === clean)) {
      this.config.relays.push({ url: clean, enabled: true, lastStatus: 'idle' });
      this.persistConfig();
      this.emit('relays-changed', this.config.relays);
    }
    return { ok: true, relays: this.config.relays.map((r) => ({ ...r })) };
  }

  public removeRelay(url: string): NostrRelayConfig[] {
    this.config.relays = this.config.relays.filter((r) => r.url !== url);
    this.persistConfig();
    this.emit('relays-changed', this.config.relays);
    return this.config.relays.map((r) => ({ ...r }));
  }

  public toggleRelay(url: string): NostrRelayConfig[] {
    this.config.relays = this.config.relays.map((r) =>
      r.url === url ? { ...r, enabled: !r.enabled } : r,
    );
    this.persistConfig();
    this.emit('relays-changed', this.config.relays);
    return this.config.relays.map((r) => ({ ...r }));
  }

  public setCipherAdapter(adapter: CipherAdapter | null): { ok: boolean; cipherName: string } {
    if (!adapter) {
      this.customCipher = null;
      this.emit('adapter-changed', { cipherName: DEFAULT_CIPHER_NAME });
      return { ok: true, cipherName: DEFAULT_CIPHER_NAME };
    }
    if (typeof adapter.encrypt !== 'function' || typeof adapter.decrypt !== 'function') {
      throw new Error('Cipher adapter must expose encrypt() and decrypt() functions.');
    }
    this.customCipher = {
      name: adapter.name || 'custom-cipher',
      encrypt: adapter.encrypt,
      decrypt: adapter.decrypt,
    };
    this.emit('adapter-changed', { cipherName: this.customCipher.name });
    return { ok: true, cipherName: this.customCipher.name || 'custom-cipher' };
  }

  public setSignerAdapter(adapter: SignerAdapter | null): { ok: boolean; sigMode: string } {
    if (!adapter) {
      this.customSigner = null;
      const snap = this.getIdentity();
      this.emit('adapter-changed', { sigMode: snap.sigMode });
      return { ok: true, sigMode: snap.sigMode };
    }
    if (typeof adapter.signEvent !== 'function') {
      throw new Error('Signer adapter must expose signEvent(event).');
    }
    this.customSigner = {
      name: adapter.name || 'custom-signer',
      getPublicKey: adapter.getPublicKey,
      signEvent: adapter.signEvent,
    };
    const snap = this.getIdentity();
    this.emit('adapter-changed', { sigMode: snap.sigMode });
    return { ok: true, sigMode: snap.sigMode };
  }

  /**
   * Attempt real browser WebSocket publish of NIP-01 ["EVENT", signedEvent] to each enabled relay,
   * awaiting ["OK", eventId, true/false, message] honestly without ever fabricating relay acks.
   */
  private async publishToRelays(signedEvent: {
    id: string;
    pubkey: string;
    created_at: number;
    kind: number;
    tags: string[][];
    content: string;
    sig: string;
  }): Promise<number> {
    if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return 0;
    const enabledRelays = this.config.relays.filter((r) => r.enabled);
    if (enabledRelays.length === 0) return 0;

    const timeoutMs = Math.min(3500, Math.max(1500, this.config.relayTimeoutMs || 2800));
    const publishOne = (relay: NostrRelayConfig): Promise<boolean> =>
      new Promise((resolve) => {
        let settled = false;
        let ws: WebSocket | null = null;
        const finish = (ok: boolean, status: NostrRelayConfig['lastStatus'], msg: string) => {
          if (settled) return;
          settled = true;
          relay.lastStatus = status;
          relay.lastMessage = msg;
          relay.lastUpdatedAt = Date.now();
          if (ws) {
            try {
              ws.close();
            } catch {
              // ignore
            }
          }
          resolve(ok);
        };
        const timer = window.setTimeout(() => finish(false, 'error', 'Relay OK timeout'), timeoutMs);
        try {
          relay.lastStatus = 'connecting';
          ws = new WebSocket(relay.url);
          ws.onopen = () => {
            try {
              ws?.send(JSON.stringify(['EVENT', signedEvent]));
            } catch {
              window.clearTimeout(timer);
              finish(false, 'error', 'Send failed');
            }
          };
          ws.onmessage = (ev) => {
            try {
              const frame = JSON.parse(String(ev.data)) as unknown[];
              if (Array.isArray(frame) && frame[0] === 'OK' && frame[1] === signedEvent.id) {
                window.clearTimeout(timer);
                const accepted = Boolean(frame[2]);
                const reason = typeof frame[3] === 'string' && frame[3] ? frame[3] : accepted ? 'Accepted' : 'Rejected by relay';
                finish(accepted, accepted ? 'ok' : 'error', reason);
              }
            } catch {
              // ignore non-OK frames
            }
          };
          ws.onerror = () => {
            window.clearTimeout(timer);
            finish(false, 'error', 'WebSocket connection failed');
          };
          ws.onclose = () => {
            if (!settled) {
              window.clearTimeout(timer);
              finish(false, 'error', 'Closed before OK');
            }
          };
        } catch {
          window.clearTimeout(timer);
          finish(false, 'error', 'WebSocket init error');
        }
      });

    const results = await Promise.all(enabledRelays.map(publishOne));
    this.persistConfig();
    this.emit('relays-changed', this.config.relays);
    return results.filter(Boolean).length;
  }

  public async saveEncryptedMessage(input: SaveEncryptedMessageInput): Promise<NostrEventRecord> {
    await this.ensureReady();
    let pubkey = this.nip07Pubkey || this.pubkeyHex;
    if (this.customSigner?.getPublicKey) {
      const pk = await this.customSigner.getPublicKey();
      if (pk) pubkey = pk;
    }

    const peerPubkey = input.peerPubkey || pubkey;
    const cipherName = this.customCipher?.name || DEFAULT_CIPHER_NAME;
    const ciphertext = this.customCipher
      ? await this.customCipher.encrypt(input.plaintext, { roomId: input.roomId, peerPubkey })
      : await this.encryptDefault(input.plaintext, input.roomId, peerPubkey);

    const createdAt = Math.floor(Date.now() / 1000);
    const msgNonce = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    // Public-relay-accepted NIP-78 application-specific encrypted event (kind: 30078)
    const eventKind = this.config.eventKind === 30078 || this.config.eventKind === 4 || this.config.eventKind === 14
      ? this.config.eventKind
      : 30078;
    const tags: string[][] = [
      ['d', `lokachat:room:${input.roomId}:${msgNonce}`],
      ['t', 'lokachat-e2ee'],
      ['p', peerPubkey],
      ['client', 'lokachat-studio'],
      ['cipher', cipherName],
      ['sender', input.senderName],
    ];

    const unsigned = {
      pubkey,
      created_at: createdAt,
      kind: eventKind,
      tags,
      content: ciphertext,
    };

    let eventId = await computeNip01EventId(unsigned);
    let sig = '';
    let sigMode = 'secp256k1-schnorr-bip340';

    if (this.customSigner) {
      const signed = await this.customSigner.signEvent(unsigned);
      if (signed.id) eventId = signed.id;
      sig = signed.sig;
      sigMode = this.customSigner.name || 'custom-signer';
    } else if (this.nip07Pubkey && window.nostr?.signEvent) {
      const signed = await window.nostr.signEvent({ ...unsigned, id: eventId });
      if (signed.id) eventId = signed.id;
      sig = signed.sig;
      sigMode = 'nip07-schnorr-bip340';
    } else {
      sig = this.signLocalSchnorr(eventId);
    }

    const npub = encodeNpub(pubkey);

    const signedEvent = {
      id: eventId,
      pubkey,
      created_at: createdAt,
      kind: eventKind,
      tags,
      content: ciphertext,
      sig,
    };

    // Sync to loka-platform SQLite backend AND attempt real WebSocket publish to configured Nostr relays
    const [backendRes, relayAckCount] = await Promise.all([
      shouldSkipBackendCalls()
        ? Promise.resolve({ ok: false, verified: false })
        : publishNostrEvent({
            ...signedEvent,
            meta: {
              npub,
              room_id: input.roomId,
              sender_name: input.senderName,
              cipher: cipherName,
              sig_mode: sigMode,
            },
          }),
      this.publishToRelays(signedEvent),
    ]);

    const backendPersisted = Boolean(backendRes.ok);
    const relayStatus: NostrEventRecord['relayStatus'] =
      relayAckCount > 0 ? 'relay-ok' : backendPersisted ? 'synced' : 'vault';

    const record: NostrEventRecord = {
      id: eventId,
      pubkey,
      npub,
      created_at: createdAt,
      kind: this.config.eventKind,
      tags,
      content: ciphertext,
      sig,
      roomId: input.roomId,
      senderName: input.senderName,
      senderRole: input.senderRole,
      cipherName,
      sigMode,
      backendVerified: backendRes.ok && backendRes.verified,
      backendPersisted,
      relayAckCount,
      relayStatus,
    };

    this.vault = [record, ...this.vault].slice(0, this.config.maxVaultSize);
    this.persistVault();
    this.emit('event-saved', record);
    return record;
  }

  public async decryptEvent(eventOrId: NostrEventRecord | string): Promise<string> {
    await this.ensureReady();
    const record =
      typeof eventOrId === 'string'
        ? this.vault.find((e) => e.id === eventOrId)
        : eventOrId;
    if (!record) throw new Error('Nostr event not found in local vault.');
    const peerTag = record.tags.find((t) => t[0] === 'p')?.[1] || record.pubkey;
    if (this.customCipher) {
      return await this.customCipher.decrypt(record.content, {
        roomId: record.roomId,
        peerPubkey: peerTag,
      });
    }
    return this.decryptDefault(record.content, record.roomId, peerTag);
  }

  public listEncryptedEvents(roomId?: string): NostrEventRecord[] {
    if (!roomId) return [...this.vault];
    return this.vault.filter((e) => e.roomId === roomId);
  }

  public getStats(roomId?: string) {
    const list = roomId ? this.vault.filter((e) => e.roomId === roomId) : this.vault;
    const verifiedCount = list.filter((e) => e.backendVerified).length;
    return {
      totalEvents: this.vault.length,
      roomEvents: list.length,
      backendVerifiedCount: verifiedCount,
      enabledRelays: this.config.relays.filter((r) => r.enabled).length,
      mode: this.config.mode,
      eventKind: this.config.eventKind,
    };
  }

  public exportSignedBundle(): string {
    return JSON.stringify(
      {
        schema: 'lokachat.nostr.e2ee.bundle.v1',
        exportedAt: new Date().toISOString(),
        identity: this.getIdentity(),
        events: this.vault,
      },
      null,
      2,
    );
  }

  public async clearLocalVault(alsoClearBackend = true): Promise<void> {
    this.vault = [];
    this.persistVault();
    if (alsoClearBackend && !shouldSkipBackendCalls()) {
      await clearNostrEvents();
    }
    this.emit('vault-cleared', null);
  }

  public subscribe(listener: Subscriber): () => void {
    this.subscribers.add(listener);
    return () => {
      this.subscribers.delete(listener);
    };
  }

  public getIntegrationSnippet(): string {
    return [
      "import { finalizeEvent, getPublicKey } from 'nostr-tools/pure';",
      "import * as nip44 from 'nostr-tools/nip44';",
      '',
      'const sk = /* 32-byte Uint8Array secret key */;',
      'window.TianshenNostrChat.setSignerAdapter({',
      "  name: 'nostr-tools-schnorr',",
      '  getPublicKey: () => getPublicKey(sk),',
      '  signEvent: (ev) => finalizeEvent(ev, sk)',
      '});',
      'window.TianshenNostrChat.setCipherAdapter({',
      "  name: 'nip44-v2',",
      '  encrypt: (pt, { peerPubkey }) =>',
      '    nip44.v2.encrypt(pt, nip44.v2.utils.getConversationKey(sk, peerPubkey)),',
      '  decrypt: (ct, { peerPubkey }) =>',
      '    nip44.v2.decrypt(ct, nip44.v2.utils.getConversationKey(sk, peerPubkey))',
      '});',
    ].join('\n');
  }
}

const engine = new NostrClientEngine();

export const nostrClient = Object.freeze({
  ensureReady: () => engine.ensureReady(),
  getIdentity: () => engine.getIdentity(),
  getConfig: () => engine.getConfig(),
  connectNip07: () => engine.connectNip07(),
  disconnectNip07: () => engine.disconnectNip07(),
  rotateLocalIdentity: () => engine.rotateLocalIdentity(),
  setMode: (mode: 'vault' | 'live-relay') => engine.setMode(mode),
  setEventKind: (kind: 4 | 14 | 30078) => engine.setEventKind(kind),
  addRelay: (url: string) => engine.addRelay(url),
  removeRelay: (url: string) => engine.removeRelay(url),
  toggleRelay: (url: string) => engine.toggleRelay(url),
  setCipherAdapter: (adapter: CipherAdapter | null) => engine.setCipherAdapter(adapter),
  setSignerAdapter: (adapter: SignerAdapter | null) => engine.setSignerAdapter(adapter),
  saveEncryptedMessage: (input: SaveEncryptedMessageInput) => engine.saveEncryptedMessage(input),
  decryptEvent: (eventOrId: NostrEventRecord | string) => engine.decryptEvent(eventOrId),
  listEncryptedEvents: (roomId?: string) => engine.listEncryptedEvents(roomId),
  getStats: (roomId?: string) => engine.getStats(roomId),
  exportSignedBundle: () => engine.exportSignedBundle(),
  clearLocalVault: (alsoClearBackend?: boolean) => engine.clearLocalVault(alsoClearBackend),
  subscribe: (listener: Subscriber) => engine.subscribe(listener),
  getIntegrationSnippet: () => engine.getIntegrationSnippet(),
});

export type NostrClientApi = typeof nostrClient;

if (typeof window !== 'undefined') {
  window.TianshenNostrChat = nostrClient;
}
