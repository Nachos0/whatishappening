import { decodeXml } from './news.mjs';

const maxBytes = 500;
const maxConcurrent = 4;
const cacheLimit = 512;
const successLifetime = 24 * 60 * 60_000;
const failureLifetime = 60_000;
const quotaPause = 5 * 60_000;
const targetLanguages = new Set(['ar', 'fr', 'es']);

export function createTranslator(fetchTranslation = fetch) {
  const cache = new Map();
  const queue = [];
  let running = 0;
  let quotaUntil = 0;

  function startNext() {
    if (running >= maxConcurrent || !queue.length) return;
    running++;
    void queue.shift()().finally(() => {
      running--;
      startNext();
    });
  }

  async function request(original, language, signal) {
    if (Date.now() < quotaUntil || signal.aborted) return original;
    const url = new URL('https://api.mymemory.translated.net/get');
    url.search = new URLSearchParams({ q: original.text, langpair: 'en|' + language });
    try {
      const response = await fetchTranslation(url, { signal, headers: { accept: 'application/json' } });
      if (response.status === 403 || response.status === 429) quotaUntil = Date.now() + quotaPause;
      if (!response.ok) return original;
      const result = await response.json();
      const status = Number(result.responseStatus);
      if (result.quotaFinished === true || status === 403 || status === 429) quotaUntil = Date.now() + quotaPause;
      if (status !== 200 || typeof result.responseData?.translatedText !== 'string') return original;

      const text = decodeXml(result.responseData.translatedText).trim();
      if (!text || text === original.text) return original;
      if (language === 'ar' && !/\p{Script=Arabic}/u.test(text)) return original;
      return { text, language };
    } catch {
      return original;
    }
  }

  return function translate(text, language) {
    const original = { text, language: 'en' };
    if (!text || !targetLanguages.has(language) || Buffer.byteLength(text, 'utf8') > maxBytes) {
      return Promise.resolve(original);
    }

    const key = language + '\0' + text;
    const existing = cache.get(key);
    if (existing && existing.expires > Date.now()) return existing.result;
    if (Date.now() < quotaUntil) return Promise.resolve(original);

    const entry = { expires: Infinity };
    const signal = AbortSignal.timeout(3_500);
    entry.result = new Promise((resolve) => {
      queue.push(async () => {
        const result = await request(original, language, signal);
        entry.expires = Date.now() + (result.language === language ? successLifetime : failureLifetime);
        resolve(result);
      });
    });
    cache.delete(key);
    cache.set(key, entry);
    if (cache.size > cacheLimit) cache.delete(cache.keys().next().value);
    startNext();
    return entry.result;
  };
}
