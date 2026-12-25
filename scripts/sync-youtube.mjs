// src/data/watch.yaml に載せた動画の情報を YouTube から取得し、src/data/youtube.json に保存する。
// 使い方: YOUTUBE_API_KEY=xxx npm run watch:sync
// キーがない・API が失敗したときは、保存済みの値を残し、足りないタイトルだけ公開情報（oEmbed）で補う。
import { readFile, writeFile } from 'node:fs/promises';
import { parse } from 'yaml';

const CONFIG_FILE = new URL('../src/data/watch.yaml', import.meta.url);
const CACHE_FILE = new URL('../src/data/youtube.json', import.meta.url);
const API_URL = 'https://www.googleapis.com/youtube/v3';

const isId = (id) => typeof id === 'string' && !id.startsWith('TODO');

async function get(url, headers) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${new URL(url).pathname} の取得に失敗しました（${res.status}）`);
  return res;
}

/** キーは URL に含めず、ヘッダーで渡す（ログに残さないため） */
async function callApi(path, params, key) {
  const res = await get(`${API_URL}/${path}?${new URLSearchParams(params)}`, { 'X-goog-api-key': key });
  return res.json();
}

/** ISO 8601 の長さ（PT1H2M3S）→ 秒 */
function parseDuration(text = '') {
  const m = text.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return null;
  const [d, h, min, s] = m.slice(1).map((v) => Number(v ?? 0));
  return d * 86400 + h * 3600 + min * 60 + s || null;
}

/** 取得できた動画だけを返す（非公開・削除済みの動画は応答に含まれない） */
async function fetchVideos(ids, key) {
  const videos = {};
  for (let i = 0; i < ids.length; i += 50) {
    const { items } = await callApi(
      'videos',
      { part: 'snippet,contentDetails', id: ids.slice(i, i + 50).join(','), maxResults: 50 },
      key,
    );
    for (const { id, snippet, contentDetails } of items) {
      videos[id] = {
        title: snippet.title,
        duration: parseDuration(contentDetails.duration),
        hd: Boolean(snippet.thumbnails.maxres),
      };
    }
  }
  return videos;
}

async function fetchPlaylist(playlistId, key) {
  const ids = [];
  let pageToken = '';
  do {
    const page = await callApi(
      'playlistItems',
      { part: 'contentDetails', playlistId, maxResults: 50, ...(pageToken && { pageToken }) },
      key,
    );
    // 非公開・削除済みの動画には公開日がない
    ids.push(...page.items.filter((i) => i.contentDetails.videoPublishedAt).map((i) => i.contentDetails.videoId));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return ids;
}

/** 公開情報からタイトルを取る。見られない動画は null */
async function fetchTitle(id) {
  const url = `https://www.youtube.com/oembed?${new URLSearchParams({ format: 'json', url: `https://www.youtube.com/watch?v=${id}` })}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if ([400, 401, 403, 404].includes(res.status)) return null;
  if (!res.ok) throw new Error(`oEmbed の取得に失敗しました（${res.status}）`);
  return (await res.json()).title;
}

async function main() {
  const config = parse(await readFile(CONFIG_FILE, 'utf8'));
  const cache = JSON.parse(await readFile(CACHE_FILE, 'utf8').catch(() => '{"videos":{},"playlists":{}}'));
  const warn = (e) => console.warn(`[watch] ${e.message}。前回の値を使います。`);

  const ids = [
    ...new Set([
      ...config.starter.map((v) => v.id),
      ...config.purposes.flatMap((p) => p.videos.map((v) => v.id)),
      ...config.series.flatMap((s) => [s.first, ...(s.episodes ?? [])]),
    ]),
  ].filter(isId);

  const key = process.env.YOUTUBE_API_KEY;
  let videos;
  if (key) {
    try {
      const playlists = {};
      for (const { playlist } of config.series) {
        if (isId(playlist)) playlists[playlist] = await fetchPlaylist(playlist, key);
      }
      videos = await fetchVideos(ids, key);
      cache.playlists = playlists;
    } catch (e) {
      warn(e);
    }
  } else {
    console.warn('[watch] YOUTUBE_API_KEY がないため、動画の長さと再生リストの中身は更新しません。');
  }

  if (!videos) {
    videos = {};
    for (const id of ids) {
      if (cache.videos[id]) {
        videos[id] = cache.videos[id];
        continue;
      }
      try {
        const title = await fetchTitle(id);
        if (title) videos[id] = { title, duration: null, hd: false };
      } catch (e) {
        warn(e);
      }
    }
  }

  // 差分が読みやすいよう1動画1行・ID 順で書き出す
  const lines = Object.keys(videos).sort().map((id) => `    ${JSON.stringify(id)}: ${JSON.stringify(videos[id])}`);
  await writeFile(
    CACHE_FILE,
    `{\n  "videos": {\n${lines.join(',\n')}\n  },\n  "playlists": ${JSON.stringify(cache.playlists)}\n}\n`,
  );
  console.log(`[watch] 動画 ${lines.length} / ${ids.length} 件を保存しました。`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
