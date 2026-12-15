import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadFeed } from '../src/feed.js';

const URL_A = 'https://example.test/a.zip';

function fakeFetch(body, { ok = true } = {}) {
  const calls = [];
  const impl = async (url) => {
    calls.push(url);
    if (!ok) {
      return { ok: false, status: 503 };
    }
    return { ok: true, arrayBuffer: async () => Buffer.from(body) };
  };
  return { impl, calls };
}

const tempDir = () => mkdtemp(path.join(tmpdir(), 'stran-'));

test('the feed is downloaded once, then served from the cache', async () => {
  const dataDir = await tempDir();
  const { impl, calls } = fakeFetch('zip-1');
  assert.equal((await loadFeed(URL_A, { dataDir, fetchImpl: impl })).buffer.toString(), 'zip-1');
  assert.equal((await loadFeed(URL_A, { dataDir, fetchImpl: impl })).buffer.toString(), 'zip-1');
  assert.equal(calls.length, 1);
});

test('force downloads the feed again', async () => {
  const dataDir = await tempDir();
  const { impl, calls } = fakeFetch('zip-1');
  await loadFeed(URL_A, { dataDir, fetchImpl: impl });
  await loadFeed(URL_A, { dataDir, fetchImpl: impl, force: true });
  assert.equal(calls.length, 2);
});

test('a cache older than a day is refreshed, a cache of another address is ignored', async () => {
  const dataDir = await tempDir();
  const first = fakeFetch('old');
  await loadFeed(URL_A, { dataDir, fetchImpl: first.impl });
  const old = new Date(Date.now() - 2 * 24 * 3600_000);
  await utimes(path.join(dataDir, 'stran-gtfs.zip'), old, old);
  const second = fakeFetch('new');
  assert.equal(
    (await loadFeed(URL_A, { dataDir, fetchImpl: second.impl })).buffer.toString(),
    'new',
  );
  const third = fakeFetch('other');
  const other = await loadFeed('https://example.test/b.zip', { dataDir, fetchImpl: third.impl });
  assert.equal(other.buffer.toString(), 'other');
});

test('the stale cache is used when the download fails', async () => {
  const dataDir = await tempDir();
  await loadFeed(URL_A, { dataDir, fetchImpl: fakeFetch('cached').impl });
  const { impl } = fakeFetch('', { ok: false });
  const feed = await loadFeed(URL_A, { dataDir, fetchImpl: impl, force: true });
  assert.equal(feed.buffer.toString(), 'cached');
});

test('a failed download without cache is an error', async () => {
  const dataDir = await tempDir();
  await assert.rejects(
    loadFeed(URL_A, { dataDir, fetchImpl: fakeFetch('', { ok: false }).impl }),
    /download failed: HTTP 503/,
  );
});

test('an unwritable cache does not stop the integration', async () => {
  const dir = await tempDir();
  // A file where the directory should be: mkdir fails.
  const blocker = path.join(dir, 'file');
  await writeFile(blocker, 'x');
  const feed = await loadFeed(URL_A, { dataDir: blocker, fetchImpl: fakeFetch('ok').impl });
  assert.equal(feed.buffer.toString(), 'ok');
});
