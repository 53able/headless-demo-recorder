# headless-demo-recorder: 開発者向けメモ

## Commands

- 検証の単一入口：`bun run check`（型検査 → `bun test`）。タスクと変更を閉じる前にグリーンにする。テストの一部は実物の agent-browser を起動する。
- 録画関連の変更は、下の「実録画での確認」も行う。

## 配布と構成

- 運用ガイドの正本は `skills/headless-demo-recorder/SKILL.md`。このリポジトリ内で録画を試すときも SKILL.md の手順に従う。
- 配布は [skills](https://github.com/vercel-labs/skills) CLI（`npx skills add 53able/headless-demo-recorder`）で行う。`skills/headless-demo-recorder/` の中身（`SKILL.md`、`references/`、`scripts/`、`assets/`）がそのまま利用者の `.agents/skills/` や `~/.claude/skills/` に置かれ、リポジトリ直下・`tests/`・`demo/`・`docs/` は配られない。
  - CLI からスキルの外のファイルを参照しない。導入先には `skills/headless-demo-recorder/` しか置かれず、外を指すパスは壊れるため。代わりにパスは `import.meta.url` 基準でスキルのディレクトリ内に閉じ、要るファイルは `assets/` に置く。
  - 実行時の依存パッケージを足さない。導入先では `bun install` されず、`bun scripts/cli.ts` がそのまま動く必要があるため。代わりに Bun と Node の標準 API で書き、ブラウザ側のコードが要るなら `demo/howto` でビルドした生成物を `assets/` に同梱する（wterm と同じ形）。
  - `SKILL.md` の frontmatter の `name` はディレクトリ名と一致させる。
- CLI の実体は `skills/headless-demo-recorder/scripts/cli.ts`。リポジトリルートで `bun skills/headless-demo-recorder/scripts/cli.ts <command>` と呼ぶ。
- 型定義は `skills/headless-demo-recorder/scripts/types.ts`、example は `skills/headless-demo-recorder/assets/`（リポジトリルートを cwd にした形で書く。`bun test` が全件を検証する）。
- `SKILL.md` には毎回必要な手順だけを置き、session・file ソース・composition・Codex のサンドボックスのように一部の依頼でしか要らない手順は `references/` に置いて SKILL.md から読ませる。入力 JSON の形式と制約は `scripts/types.ts`（`schema` が返す）に書き、別の文書に写さない。
- `assets/wterm/client.js` と `client.css` は生成物。手で編集せず、`docs/changes/2026-12-14-wterm-recording/tasks.md` の手順で `demo/howto` から再生成する。
- 実録画での確認: `scripts/capture/`、`render.ts`、`compile.ts`、`inspect.ts` を変えたときは、`bun test` に加えて実際に録画する。最低限、`assets/desktop-calculator.json` の `run` と、`edit.idleSpeedupMs` を付けた desktop の `session`（`start` → `observe` / `act` を数手 → `stop` → `render`）を行い、書き出した動画を `inspect --video <出力>` して、各コマの操作・マーカー・字幕が一致することを目視する。inspect の時刻のずれと agent-desktop の読み取り失敗は、単体テストでは見つからず実録画で初めて分かった。
- 外部ツールの版: 版の数字の正本は `skills/headless-demo-recorder/scripts/doctor.ts` の `TOOL_VERSIONS`（README の必要環境は `tests/versions.test.ts` が照合する）。新しい版が出ると `doctor` が `warnings` で知らせる。agent-browser / agent-desktop の新しい版で上の実録画での確認と `bun test` を通したら `verified` を上げ、SKILL.md と README の「○○で実測」の記述をその版で確かめ直す。コードが新しい版の挙動に頼るようになったら `min` も上げる（既定の挙動の変更なのでマイナー版）。
- 配布の形での確認: 一時ディレクトリで `npx skills add <リポジトリの絶対パス> --skill headless-demo-recorder -a claude-code -a codex -y` を実行し、`bun .agents/skills/headless-demo-recorder/scripts/cli.ts schema` が `ok:true` を返すことを確かめる。
- リリース: バージョンは `package.json` の `version` だけに書く。利用者から見える変更を含む PR の中で上げ（0.x のあいだは、既定の挙動を変えるならマイナー、修正だけならパッチ）、スカッシュマージ後、タグの作成・push と GitHub Release の作成に明示的な許可を得てから、そのマージコミットへ注釈付きタグ `vX.Y.Z` を打って push する（`git tag -a vX.Y.Z <merge-commit> -m "vX.Y.Z: <PR の件名>"`、`git push origin vX.Y.Z`）。続けて GitHub Release を作る（`gh release create vX.Y.Z --verify-tag --title vX.Y.Z --notes-file <ノート>`）。ノートには概要、既定の挙動の変更と戻し方、変更点、既知の問題、版を固定した導入コマンドを書く（形は v0.3.0 の Release に合わせる）。
  - `npx skills update` はバージョン番号を見ない。スキルフォルダの git ツリーハッシュを既定ブランチと比べるので、`main` へのマージがそのまま既定の導入者に届く。`package.json` だけの変更は届かない。
  - タグは版を固定した導入（`npx skills add https://github.com/53able/headless-demo-recorder/tree/vX.Y.Z/skills/headless-demo-recorder`）に使われる。固定した導入は `skills update` でもそのタグに留まる。

## 作業の進め方

- 変更ごとの仕様・計画・タスクは `docs/changes/<日付>-<名前>/` に置く。
- 人の確認が必須の変更：`docs/human-review-rules` のパスや内容に一致する変更。マージ前に Owners が確認する。ローカルの編集・検査は妨げない。
- コミットなど編集・ローカル検査以外の操作には、その操作と範囲への明示的な許可が要る。既に明示された許可は、その範囲で保持する。
- 外向き操作（push、PR、マージ、デプロイ、外部への送信、本番データの変更）は人の指示でだけ行う。過去の個別依頼を恒久的な許可に広げない。許可は依頼ごとの範囲でしか確かめられないため、範囲外の操作が要るときは改めて依頼者に聞く。
- 費用・時間の上限は未設定。
- 手動段階のネイティブスキル起動には利用者の明示的な指示が要る。手順の参照は依頼と権限の範囲で行う。スキルを起動しても個別操作の許可や仕様・計画の承認は得られない。

## Boundaries

- Always：編集とローカルの検査（`bun run check`、実録画）。不確実なときは推測で進めず、止まって Owners に質問する。
- Ask first（正当だが取り消しにくい）：
  - `package.json` / `bun.lock`（`demo/howto/` のものを含む）の依存の追加・更新。スキル本体は導入先で `bun install` されず、`demo/howto` の依存は同梱する生成物に入るため。
  - タグ `vX.Y.Z` と GitHub Release の作成。版を固定した導入者が参照し続けるため。
- Never：
  - `main` へ直接 push しない。`main` は保護されておらず、push がそのまま `npx skills update` の利用者に届くため。代わりにブランチを切って PR を出す。
  - 利用者の実アプリ（Terminal.app を含む）へ、明示の依頼なしに入力しない。上の「実録画での確認」が指定する `assets/desktop-calculator.json`（計算機）は依頼済みとして扱う。誤操作を取り消せないため。ターミナルの録画は wterm の専用シェルで行う（`references/terminal.md`）。

## Owners

- spec の承認、高リスク変更（`docs/human-review-rules` に一致する変更）のレビュー、承認済み MCP/CLI リスト（`docs/tools.md`）の管理、停止時の問い合わせ先：53able（リポジトリ所有者）
