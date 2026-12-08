'use strict';
/* global module */
// Web Crypto dışında kripto uygulaması yok. Şifreleme, anahtarın bulunduğu profilin ele geçirilmesini önlemez.
(() => {
  'use strict';
  const APP = 'legaluga-uyap-asistani', ITERATIONS = 600000, MAX_BYTES = 48 * 1024 * 1024;
  // Okunabilen yinelemeler açık listedir: yazma değeri değişse de eski yedekler başlıktaki değerle açılır.
  const BACKUP_ITERATIONS = new Set([600000]);
  // Yazma ve okuma alt sınırı ayrıdır: yeni yedek 10 karakter ister, önceki sürümlerin 6-9 karakterli parolayla aldığı yedek açılır.
  const BACKUP_PASSWORD_MIN_LENGTH = 10, BACKUP_PASSWORD_OPEN_MIN_LENGTH = 6, BACKUP_PASSWORD_MAX_LENGTH = 1024;
  const enc = new TextEncoder(), dec = new TextDecoder('utf-8', { fatal: true });
  const b64 = bytes => {
    if (typeof bytes.toBase64 === 'function') return bytes.toBase64();
    // Spread typed array'i iterator ile açar ve büyük zarflarda birkaç kat yavaştır; apply aynı çıktıyı verir.
    let text = '';
    for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(text);
  };
  const invalidBase64 = () => new Error('Şifreli veri biçimi geçersiz.');
  // fromBase64 ASCII boşluklarını yok sayar; çıktı uzunluğu her karakterin Base64 verisi olarak çözüldüğünü doğrular.
  const nativeUn64 = (text, padding) => {
    let out;
    try { out = Uint8Array.fromBase64(text, { lastChunkHandling: 'strict' }); } catch (e) { throw e instanceof SyntaxError ? invalidBase64() : e; }
    if (out.length !== text.length / 4 * 3 - padding) throw invalidBase64();
    return out;
  };
  const fallbackUn64 = text => {
    // atob'un boşluk kabulüne güvenilmez; alfabe ayrıca doğrulanır.
    if (/[^A-Za-z0-9+/=]/.test(text)) throw invalidBase64();
    const binary = atob(text), out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  };
  function un64(text, max = MAX_BYTES + 16) {
    // Uzun şifreli planlarda tekrar eden Base64 grupları RegExp stackini taşırabilir; sondaki padding ayrı doğrulanır.
    if (typeof text !== 'string' || text.length > Math.ceil(max / 3) * 4 || text.length % 4) throw invalidBase64();
    const padding = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0, firstPadding = text.indexOf('=');
    if (firstPadding >= 0 && firstPadding !== text.length - padding) throw invalidBase64();
    const out = typeof Uint8Array.fromBase64 === 'function' ? nativeUn64(text, padding) : fallbackUn64(text);
    if (out.length > max) throw new Error('Şifreli veri sınırı aşıldı.');
    return out;
  }
  const random = length => crypto.getRandomValues(new Uint8Array(length));
  const jsonBytes = value => {
    const bytes = enc.encode(JSON.stringify(value));
    if (bytes.length > MAX_BYTES) throw new Error('Veri 48 MiB şifreleme sınırını aşıyor.');
    return bytes;
  };
  async function encrypt(key, value, context) {
    const iv = random(12), bytes = jsonBytes(value);
    try {
      const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(context), tagLength: 128 }, key, bytes);
      return { iv: b64(iv), data: b64(new Uint8Array(data)) };
    } finally { bytes.fill(0); }
  }
  async function decrypt(key, value, context) {
    const iv = un64(value.iv, 12), bytes = un64(value.data);
    if (iv.length !== 12 || bytes.length < 16) throw new Error('Şifreli veri biçimi geçersiz.');
    let plain;
    try {
      plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(context), tagLength: 128 }, key, bytes));
      if (plain.length > MAX_BYTES) throw new Error('Şifreli veri sınırı aşıldı.');
      return JSON.parse(dec.decode(plain));
    } finally { plain?.fill(0); }
  }
  const isEnvelope = value => value?.uhdEncrypted === 1;
  async function seal(key, keyId, name, value, exists = true) {
    return { uhdEncrypted: 1, version: 1, keyId, ...await encrypt(key, { exists, ...(exists ? { value } : {}) }, `${APP}|local|1|${keyId}|${name}`) };
  }
  async function open(key, keyId, name, value) {
    if (!isEnvelope(value) || value.version !== 1 || value.keyId !== keyId) throw new Error('Yerel veri anahtarı veya biçimi uyuşmuyor. Veriler değiştirilmedi.');
    const decoded = await decrypt(key, value, `${APP}|local|1|${keyId}|${name}`);
    if (!decoded || typeof decoded.exists !== 'boolean') throw new Error('Şifreli yerel veri bozuk.');
    return decoded;
  }
  function checkPassword(password, min) {
    if (typeof password !== 'string' || password.length < min || password.length > BACKUP_PASSWORD_MAX_LENGTH) throw new Error(`Yedek parolası ${min}–${BACKUP_PASSWORD_MAX_LENGTH} karakter olmalı.`);
  }
  async function derive(password, salt, iterations) {
    const bytes = enc.encode(password);
    try {
      const base = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey']);
      return await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    } finally { bytes.fill(0); }
  }
  const backupContext = value => `${APP}|backup|2|AES-256-GCM|PBKDF2-SHA-256|${value.iterations}|${value.salt}`;
  async function encryptBackup(value, password) {
    checkPassword(password, BACKUP_PASSWORD_MIN_LENGTH);
    const salt = random(16), key = await derive(password, salt, ITERATIONS);
    const header = { app: APP, format: 2, encrypted: true, algorithm: 'AES-256-GCM', kdf: 'PBKDF2-SHA-256', iterations: ITERATIONS, salt: b64(salt) };
    return { ...header, ...await encrypt(key, value, backupContext(header)) };
  }
  async function decryptBackup(value, password) {
    if (!value || value.app !== APP || value.format !== 2 || value.encrypted !== true || value.algorithm !== 'AES-256-GCM' || value.kdf !== 'PBKDF2-SHA-256' || !BACKUP_ITERATIONS.has(value.iterations)) throw new Error('Şifreli yedek biçimi desteklenmiyor.');
    const salt = un64(value.salt, 16);
    if (salt.length !== 16) throw new Error('Şifreli yedek biçimi geçersiz.');
    checkPassword(password, BACKUP_PASSWORD_OPEN_MIN_LENGTH);
    const key = await derive(password, salt, value.iterations);
    try { return await decrypt(key, value, backupContext(value)); }
    catch { throw new Error('Yedek açılamadı. Parola yanlış veya dosya bozulmuş; mevcut veriler değiştirilmedi.'); }
  }
  const api = { MAX_BYTES, ITERATIONS, BACKUP_PASSWORD_MIN_LENGTH, BACKUP_PASSWORD_OPEN_MIN_LENGTH, BACKUP_PASSWORD_MAX_LENGTH, isEnvelope, seal, open, encryptBackup, decryptBackup };
  globalThis.UHDVaultCrypto = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
