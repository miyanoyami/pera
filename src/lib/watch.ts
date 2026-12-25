// 公式ページの WATCH に載せるデータ。手書きの watch.yaml と、取得済みの youtube.json を合わせる。
import { parse } from 'yaml';
import watchYaml from '../data/watch.yaml?raw';
import youtube from '../data/youtube.json';

type Format = 'short' | 'video' | 'stream';

type VideoEntry = { id: string; title?: string; note?: string; format?: Format; level?: string };

type Config = {
  starter: VideoEntry[];
  purposes: { key: string; label: string; link?: { label: string; href: string }; videos: VideoEntry[] }[];
  series: { key: string; title: string; status?: string; playlist?: string; first?: string; episodes?: string[]; order?: string }[];
};

type VideoData = { title: string; duration: number | null; hd: boolean };

export type Video = {
  id: string;
  title: string;
  note?: string;
  badge: string; // 例: 動画・9:42
  level?: string;
  hd: boolean;
};

const config: Config = parse(watchYaml);
const cached = youtube.videos as Record<string, VideoData | undefined>;
const playlists = youtube.playlists as Record<string, string[] | undefined>;

const formatLabels: Record<Format, string> = { short: 'ショート', video: '動画', stream: '配信' };

const known = (value?: string) => (value && !value.startsWith('TODO') ? value : undefined);

/** 名前入りの括弧とハッシュタグを除く。「#1」のような回数は残す */
export function cleanTitle(title: string): string {
  return title
    .replace(/【[^】]*宮乃やみ[^】]*】/g, '')
    .replace(/[#＃](?!\d)[^\s【】]+/g, '')
    .replace(/【\s*】/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 秒 → [h:]mm:ss */
function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

function toBadge(format: Format | undefined, duration: number | null): string {
  const length = format !== 'short' && duration ? formatDuration(duration) : undefined;
  return [format && formatLabels[format], length].filter(Boolean).join('・');
}

function toVideo(entry: VideoEntry): Video[] {
  const data = cached[entry.id];
  if (!data) return [];
  return [{
    id: entry.id,
    title: entry.title ?? cleanTitle(data.title),
    note: entry.note,
    badge: toBadge(entry.format, data.duration),
    level: entry.level,
    hd: data.hd,
  }];
}

export const starter = config.starter.flatMap(toVideo);
export const purposes = config.purposes.map((p) => ({ ...p, videos: p.videos.flatMap(toVideo) }));

export const series = config.series.map((s) => {
  const playlist = known(s.playlist);
  const items = playlist ? playlists[playlist] : undefined;
  const episodes = s.episodes?.filter((id) => known(id) && cached[id]);
  // 抜けている回があるうちは、誤った回数を出さない
  const count = s.episodes ? (s.episodes.every(known) ? episodes!.length : undefined) : items?.length;
  const first = [known(s.first), episodes?.[0], items?.[0]].find((id) => id && (cached[id] || items?.includes(id)));
  return { key: s.key, title: s.title, status: known(s.status), count, first, playlist, ordered: !s.order };
});

/** watch.yaml の TODO と、取得できなかった動画をビルドログに出す */
export function logIssues(): void {
  const todos: string[] = [];
  const walk = (value: unknown, path: string) => {
    if (typeof value === 'string' && value.startsWith('TODO')) todos.push(`${path}: ${value}`);
    else if (value && typeof value === 'object') {
      Object.entries(value).forEach(([k, v]) => walk(v, `${path}.${(v as { key?: string })?.key ?? k}`));
    }
  };
  walk(config.series, 'series');
  walk(config.purposes, 'purposes');
  walk(config.starter, 'starter');

  const ids = [
    ...config.starter.map((v) => v.id),
    ...config.purposes.flatMap((p) => p.videos.map((v) => v.id)),
    ...config.series.flatMap((s) => [s.first, ...(s.episodes ?? [])]),
  ].filter((id): id is string => Boolean(known(id)));
  const missing = [...new Set(ids)].filter((id) => !cached[id]);
  const noLength = [...new Set(ids)].filter((id) => cached[id] && !cached[id].duration);

  if (todos.length) console.warn(`[watch] 未記入の TODO ${todos.length} 件:\n${todos.map((t) => `  - ${t}`).join('\n')}`);
  if (missing.length) console.warn(`[watch] 取得できず表示していない動画 ${missing.length} 件: ${missing.join(', ')}`);
  if (noLength.length) console.warn(`[watch] 長さが未取得の動画 ${noLength.length} 件（YOUTUBE_API_KEY を設定して npm run watch:sync を実行してください）`);
}
