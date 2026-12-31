// 練習記録（src/data/runs.json）の読み書き。sync-garmin.mjs と add-run.mjs で共用する。
import { readFile, writeFile } from 'node:fs/promises';

const DATA_FILE = new URL('../src/data/runs.json', import.meta.url);

/** この日以降の記録だけを蓄積する */
export const SINCE = '2026-01-01';

/** この距離（m）以下の記録は誤操作などとみなして保存しない */
export const IGNORE_DISTANCE = 500;

/** フルマラソン以上の距離（m）。詳細タイムは非公開なので、公開リポジトリにも保存しない */
const SECRET_TIME_DISTANCE = 42000;

/** 計測の不具合で Garmin の獲得標高が誤っている記録の補正値（記録識別子 → m）。再同期しても誤った値に戻さない */
const ELEVATION_OVERRIDES = {
  25551717438: 100, // 2026-12-30: Garmin では 859m
  25562183486: 100, // 2026-12-31: Garmin では 744m
};

/**
 * 公開してよい項目だけの記録を作る。位置情報・開始時刻・心拍などは含めない。
 * distance: m / duration: 秒（非公開なら null）/ elevation: m / vo2max: 無ければ null
 */
export function createRun({ id, date, distance, duration, elevation, vo2max }) {
  return {
    id: String(id),
    date,
    distance: Math.round(distance),
    duration: distance >= SECRET_TIME_DISTANCE ? null : Math.round(duration),
    elevation: ELEVATION_OVERRIDES[id] ?? Math.round(elevation ?? 0),
    vo2max: vo2max ?? null,
  };
}

/**
 * 記録識別子で重複排除しながら追記する（同じ識別子は新しい内容で上書き）。
 * IGNORE_DISTANCE 以下の記録は、保存済みのものも含めて取り除く。
 */
export async function saveRuns(newRuns) {
  const current = JSON.parse(await readFile(DATA_FILE, 'utf8'));
  const byId = new Map(current.map((run) => [run.id, run]));
  const isValid = (run) => run.distance > IGNORE_DISTANCE;
  const added = newRuns.filter((run) => isValid(run) && !byId.has(run.id)).length;
  newRuns.forEach((run) => byId.set(run.id, run));

  const sorted = [...byId.values()].filter(isValid).sort(
    (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id, 'en', { numeric: true }),
  );
  // 差分が読みやすいよう1記録1行で書き出す
  const body = sorted.map((run) => `  ${JSON.stringify(run)}`).join(',\n');
  await writeFile(DATA_FILE, sorted.length ? `[\n${body}\n]\n` : '[]\n');
  return { added, total: sorted.length };
}
