// 練習記録を手動で追加する。記録識別子は登録時刻から自動で採番する。
// 使い方: npm run running:add -- 2026-12-07 5.2 28:10
//         （年月日 距離km タイム[h:]mm:ss）
import { IGNORE_DISTANCE, SINCE, createRun, saveRuns } from './runs-store.mjs';

const USAGE = '使い方: npm run running:add -- <YYYY-MM-DD> <距離km> <[h:]mm:ss>';

function parseDate(text = '') {
  const d = new Date(`${text}T00:00:00Z`);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(text) && !isNaN(d) && d.toISOString().startsWith(text);
  if (!valid) throw new Error(`年月日が正しくありません: ${text}\n${USAGE}`);
  if (text < SINCE) throw new Error(`${SINCE} より前の記録は対象外です。`);
  if (text > new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' })) throw new Error('未来の日付は登録できません。');
  return text;
}

function parseDistance(text = '') {
  const km = Number(text);
  if (!(km > 0 && km < 1000)) throw new Error(`距離が正しくありません: ${text}\n${USAGE}`);
  if (Math.round(km * 1000) <= IGNORE_DISTANCE) throw new Error(`${IGNORE_DISTANCE}m 以下の記録は登録できません。`);
  return km * 1000;
}

function parseTime(text = '') {
  const m = text.match(/^(?:(\d+):)?([0-5]?\d):([0-5]\d)$/);
  const seconds = m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0;
  if (!seconds) throw new Error(`タイムが正しくありません: ${text}\n${USAGE}`);
  return seconds;
}

async function main() {
  const [date, distance, time] = process.argv.slice(2);
  const run = createRun({
    id: `manual-${Date.now()}`,
    date: parseDate(date),
    distance: parseDistance(distance),
    duration: parseTime(time),
    elevation: 0,
    vo2max: null,
  });
  const { total } = await saveRuns([run]);
  console.log(`追加しました: ${JSON.stringify(run)}（合計 ${total} 件）`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
