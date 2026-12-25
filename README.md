## PERA

PERA はペライチの簡易LPを公開するための開発ツール・ホスティング用リポジトリです。

astro を用いて即席で LP を生成し、Github Pages によって公開します。


### プロジェクト構造

```text
.
├── public/
├── dist # 公開ディレクトリ
│   ├── index.html
│   └── ${event}
├── src/ # 実装ディレクトリ
│   └── pages/
│       ├── index.astro
│       └── ${event}.astro
└── package.json
```

## 開発
```bash
# local での動作確認
npm run dev

# ビルド
npm run build 

# ビルド成果物の動作確認
npm run preview
```

## deploy

main ブランチの src を変更すると GithubActions によって自動でビルド・更新されます。

## ランニングページ（/pera/running）

練習記録は `src/data/runs.json` に蓄積します（2026年1月以降）。リアルタイムには取得しないので、次のいずれかで更新してください。

```bash
# 指定した年月の記録を Garmin から取得（記録識別子で重複排除されるので何度実行してもよい）
API_KEY=xxx ./scripts/fetch-runs.sh 2026-11

# 2026年1月以降をまとめて取得
API_KEY=xxx npm run running:sync

# 手動で追加（年月日 距離km タイム）
npm run running:add -- 2026-12-07 5.2 28:10
```

local で実行した場合は `src/data/runs.json` をコミットして push します。
GitHub Actions の「Sync running records」を手動実行すると、取得・コミット・デプロイまで行います。事前に Secrets の `GARMIN_API_KEY` を設定してください。

- 500m 以下の記録は保存しません（保存済みのものも次の更新時に削除します）。
- 42km 以上の記録は、詳細タイムを公開しないためタイムを保存しません（平均ペースの計算からも除きます）。
- ビジュアル画像は `src/assets/images/running/visual.png` です（ビルド時に WebP へ変換します）。
- PB とシューズは `src/pages/running.astro` の先頭で編集します。

## おすすめ動画（/pera/miyanoyami の WATCH）

載せる動画・順番・ひとことは `src/data/watch.yaml` で編集します。タイトルや長さは YouTube から取得して `src/data/youtube.json` に保存します。

```bash
# 動画の情報を更新（長さの取得には YouTube Data API v3 のキーが必要）
YOUTUBE_API_KEY=xxx npm run watch:sync
```

- API キーなしでも実行できますが、取得できるのは新しく足した動画のタイトルだけで、長さは出ません。
- GitHub Actions では push 時と毎日1回、自動で更新します。事前に Secrets の `YOUTUBE_API_KEY` を設定してください。
- 取得に失敗したときは前回の `youtube.json` でビルドします。
- `TODO` の項目と取得できなかった動画は、ビルドログに一覧で出ます。
