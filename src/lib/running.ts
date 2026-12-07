// 練習記録の集計と表示形式。ページ（ビルド時）とグラフ（ブラウザ）で共用する。

export type Run = {
  id: string;
  date: string; // YYYY-MM-DD
  distance: number; // m
  duration: number | null; // 秒。詳細タイムを公開しない記録は null
  elevation: number; // m
  vo2max: number | null;
};

export type Summary = {
  distance: number; // m
  elevation: number; // m
  pace: number | null; // 秒/km
};

export type MonthStat = {
  month: string; // YYYY-MM
  vo2max: number | null;
  pace: number | null; // 秒/km
  distance: number | null; // 1回あたりの平均 m
};

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/** 平均ペースは総タイム÷総距離。タイム非公開の記録は計算から除く */
export function summarize(runs: Run[]): Summary {
  const timed = runs.filter((r) => r.duration !== null);
  const timedKm = sum(timed.map((r) => r.distance)) / 1000;
  return {
    distance: sum(runs.map((r) => r.distance)),
    elevation: sum(runs.map((r) => r.elevation)),
    pace: timedKm > 0 ? sum(timed.map((r) => r.duration!)) / timedKm : null,
  };
}

/** 日付の先頭 length 文字（4: 年, 7: 年月）でまとめ、新しい順に返す */
export function groupByPeriod(runs: Run[], length: 4 | 7): [string, Run[]][] {
  const groups = new Map<string, Run[]>();
  for (const run of runs) {
    const key = run.date.slice(0, length);
    groups.set(key, [...(groups.get(key) ?? []), run]);
  }
  return [...groups].sort(([a], [b]) => b.localeCompare(a));
}

/** 月ごとの値。VO2max はその月で最後に計測された値を使う。runs は新しい順 */
export function monthlyStats(runs: Run[]): MonthStat[] {
  return groupByPeriod(runs, 7)
    .map(([month, items]) => {
      const { distance, pace } = summarize(items);
      return {
        month,
        vo2max: items.find((r) => r.vo2max !== null)?.vo2max ?? null,
        pace,
        distance: distance / items.length,
      };
    })
    .reverse();
}

function shiftMonth(month: string, diff: number): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + diff, 1)).toISOString().slice(0, 7);
}

/**
 * 当月までの12ヶ月。走っていない月は平均距離 0、平均ペースなし（null）とする。
 * VO2max だけは計測のない月に前月の値を引き継ぐ。最初の記録より前はすべて null。
 */
export function lastTwelveMonths(stats: MonthStat[], currentMonth: string): MonthStat[] {
  const first = shiftMonth(currentMonth, -11);
  const byMonth = new Map(stats.map((s) => [s.month, s]));
  const start = stats.length && stats[0].month < first ? stats[0].month : first;

  const filled: MonthStat[] = [];
  for (let month = start; month <= currentMonth; month = shiftMonth(month, 1)) {
    const own = byMonth.get(month);
    const prev = filled.at(-1);
    filled.push({
      month,
      vo2max: own?.vo2max ?? prev?.vo2max ?? null,
      pace: own?.pace ?? null,
      distance: own?.distance ?? (stats.length && month > stats[0].month ? 0 : null),
    });
  }
  return filled.slice(-12);
}

export function formatKm(meters: number, digits: number): string {
  return (meters / 1000).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** 秒 → [h:]mm:ss */
export function formatTime(seconds: number): string {
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** YYYY-MM(-DD) → YYYY.MM(.DD) */
export const formatDate = (date: string) => date.replaceAll('-', '.');
