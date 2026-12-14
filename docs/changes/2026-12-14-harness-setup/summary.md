# harness 整備の変更サマリ（2026-12-14）

## 状態

`AGENTS.md` に反映済み。起点は HEAD の30行。並行作業で空になっていた作業ツリーの版は、利用者の指示で上書きした。

## 追加

- `package.json` に `check`（`bun run typecheck && bun test`）。検証の入口を1つにするため。終了コード 0 を確認済み。
- `docs/review-items.md`（空）、`docs/glossary.md`、`docs/tools.md`（承認済み MCP はなし）。
- AGENTS.md に追加：`## Commands`（`bun run check`）、`## Boundaries`（Always / Ask first / Never）、`## Owners`（全役割 53able）、`assets/wterm/client.js` が生成物である旨。

## AGENTS.md から削った行と理由

- 「現行仕様の参照先：…」：冒頭の正本の記述と同じ内容。
- 「v0.1.0 はこの形では導入できない」：古い版の注記で、消しても誤りは増えない。

- 「テストは `bun test`、型検査は `bun run typecheck`」と「検査：…」：`bun run check` の1行に統合。
- 「止まったときの相談先：作業を依頼した人」：`## Owners` に置き換え。

## 補強

- スキル外の参照、実行時の依存、許可の拡大について、理由と代わりの手順を追加した。
- 実録画（計算機）と「実アプリへの無断入力の禁止」の衝突を解消した。
- `demo/howto` の依存を Ask first と `docs/human-review-rules` に追加した。

## ains スキル群の廃止に伴う変更

- AGENTS.md の `## Agent skills` を `## 作業の進め方` に置き換えた。ains 固有の行（ains-review-gate による判定、tasks.md の「任せる範囲」による例外、自動統合の段階による例外、`/ains`・`$ains`）は削除した。
- `docs/ains/human-review-rules` を `docs/human-review-rules` に移した。自動で判定するゲートは無くなり、Owners がマージ前に照合する一覧になった。

## レビュー対応

- 費用・時間の上限が未設定である旨と、手動段階のネイティブスキル起動に関する共通ルールを戻した。デプロイと本番データの変更も明示的な許可を要する操作として記載した。
- リリース手順にタグと Release の事前確認を明記した。レビューで見る再発パターンは、利用するスキルに関係なく参照できる。

## 機械的に強制できていないもの

- CI が無い。`bun run check` の一部テストは実物の agent-browser を起動するため、macOS ランナーと agent-browser の導入が要る。導入するかは Owners が決める。
- `main` は保護されていない。直接 push の禁止は AGENTS.md の助言だけ。GitHub の branch protection で強制できる（Owners の操作）。
- 依存変更・タグ・Release の事前確認は助言だけ。依存変更は `docs/human-review-rules` に載っているが、照合は手作業。
- 実録画での確認は自動化していない。
