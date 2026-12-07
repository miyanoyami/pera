// Garmin Connect からランニングの記録を取得し、src/data/runs.json に追記する。
// 全期間: API_KEY=xxx npm run running:sync
// 年月指定: API_KEY=xxx ./scripts/fetch-runs.sh 2026-11
import { SINCE, createRun, saveRuns } from './runs-store.mjs';

const BASE_URL = 'https://personal.connectapi.garmin.com';
const TOKEN_ENDPOINT = `${BASE_URL}/personalapitoken-service/personal-api/personal-api-key/token`;
const ENDPOINT = `${BASE_URL}/activitylist-service/activities/search/activities`;
const PAGE_SIZE = 100;

/** 取得する期間。年月（YYYY-MM）の指定がなければ SINCE 以降すべて */
function parsePeriod(month) {
  if (month === undefined) return { from: SINCE };
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error(`年月は YYYY-MM の形式で指定してください: ${month}`);
  if (month < SINCE.slice(0, 7)) throw new Error(`${SINCE.slice(0, 7)} より前の記録は対象外です。`);
  const [y, m] = month.split('-').map(Number);
  return { from: `${month}-01`, to: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) };
}

/** API キーを、データ取得用の短期アクセストークンに交換する（応答の本文がトークンそのもの） */
async function fetchAccessToken(apiKey) {
  const res = await fetch(TOKEN_ENDPOINT, { method: 'POST', headers: { Authorization: `ApiKey ${apiKey}` } });
  if (!res.ok) throw new Error(`アクセストークンを取得できませんでした（${res.status}）。API_KEY を確認してください。`);
  const token = (await res.text()).trim();
  if (!/^[\w.~+/=-]+$/.test(token)) throw new Error('アクセストークンの応答が想定した形式ではありません。');
  return token;
}

async function fetchPage(token, { from, to }, start) {
  const params = new URLSearchParams({ activityType: 'running', limit: PAGE_SIZE, start });
  if (to) {
    params.set('startDate', from);
    params.set('endDate', to);
  }
  const url = `${ENDPOINT}?${params}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Garmin からの取得に失敗しました（${res.status}）。`);
  const activities = await res.json();
  if (!Array.isArray(activities)) throw new Error('Garmin の応答が想定した形式（配列）ではありません。');
  return activities;
}

async function main() {
  const apiKey = process.env.API_KEY;
  if (!apiKey) throw new Error('環境変数 API_KEY を設定してください。');
  const period = parsePeriod(process.argv[2]);
  const token = await fetchAccessToken(apiKey);

  // 新しい順に返ってくるので、対象期間より古い記録が出るまでページを送る
  const runs = [];
  for (let start = 0; ; start += PAGE_SIZE) {
    const page = await fetchPage(token, period, start);
    const dateOf = (a) => a.startTimeLocal.slice(0, 10);
    for (const a of page) {
      if (dateOf(a) < period.from || (period.to && dateOf(a) > period.to)) continue;
      if (!(a.distance > 0 && a.duration > 0)) continue; // 計測ミスなど距離のない記録は除く
      runs.push(
        createRun({
          id: a.activityId,
          date: dateOf(a),
          distance: a.distance,
          duration: a.duration,
          elevation: a.elevationGain,
          vo2max: a.vO2MaxValue,
        }),
      );
    }
    if (page.length < PAGE_SIZE || page.some((a) => dateOf(a) < period.from)) break;
  }

  const { added, total } = await saveRuns(runs);
  console.log(`取得 ${runs.length} 件 / 新規 ${added} 件 / 合計 ${total} 件`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
