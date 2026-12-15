# headless-demo-recorder: 開発者向けメモ

ブラウザや macOS アプリの操作を録画し、編集済みの動画を書き出すエージェントスキル。このリポジトリはその開発元。

## Commands

- Check（型検査 → テスト）：`bun run check`。変更を閉じる前にグリーンにする。テストの一部は実物の agent-browser を起動する。
- CLI：リポジトリルートで `bun skills/headless-demo-recorder/scripts/cli.ts <command>`。
- wterm クライアントの再生成：`bun install --cwd demo/howto --frozen-lockfile --ignore-scripts && bun run --cwd demo/howto build:recording-terminal`。`skills/headless-demo-recorder/assets/wterm/client.js` と `client.css` は生成物なので手で編集せず、ソース（`demo/howto/recording-terminal/`）を直して再生成し、一緒にコミットする。

## 進め方

開発は [agentic-delivery-skills](https://github.com/53able/agentic-delivery-skills) の流れで進める（spec-interviewer → plan-and-decompose → task-executor-handoff → adversarial-review-gate → safe-release-and-sre → harness-learn-and-ops）。

- spec・plan・tasks は `specs/<NNN>-<kebab-name>/` に置く。利用者から見える挙動を変える PR には spec の追加か更新を含める。
- 人に見せる前に adversarial-review-gate を通す。Layer 1 は `bun run check`。
- 用語は `docs/glossary.md`、レビューで見る再発パターンは `docs/review-items.md`、使ってよい MCP と CLI は `docs/tools.md`。

## 配布と構成

- 運用ガイドの正本は `skills/headless-demo-recorder/SKILL.md`。このリポジトリ内で録画を試すときも SKILL.md の手順に従う。
- 配布は [skills](https://github.com/vercel-labs/skills) CLI（`npx skills add 53able/headless-demo-recorder`）で行う。`skills/headless-demo-recorder/` の中身（`SKILL.md`、`references/`、`scripts/`、`assets/`）がそのまま利用者の `.agents/skills/` や `~/.claude/skills/` に置かれ、リポジトリ直下・`tests/`・`demo/`・`docs/` は配られない。
  - CLI からスキルの外のファイルを参照しない。導入先には `skills/headless-demo-recorder/` しか置かれず、外を指すパスは壊れるため。代わりにパスは `import.meta.url` 基準でスキルのディレクトリ内に閉じ、要るファイルは `assets/` に置く。
  - 実行時の依存パッケージを足さない。導入先では `bun install` されず、`bun scripts/cli.ts` がそのまま動く必要があるため。代わりに Bun と Node の標準 API で書き、ブラウザ側のコードが要るなら `demo/howto` でビルドした生成物を `assets/` に同梱する（wterm と同じ形）。
  - `SKILL.md` の frontmatter の `name` はディレクトリ名と一致させる。
- 型定義は `skills/headless-demo-recorder/scripts/types.ts`、example は `skills/headless-demo-recorder/assets/`（リポジトリルートを cwd にした形で書く。`bun test` が全件を検証する）。
- `SKILL.md` には毎回必要な手順だけを置き、session・file ソース・composition・Codex のサンドボックスのように一部の依頼でしか要らない手順は `references/` に置いて SKILL.md から読ませる。入力 JSON の形式と制約は `scripts/types.ts`（`schema` が返す）に書き、別の文書に写さない。

## 検証とリリース

- 実録画での確認: `scripts/capture/`、`render.ts`、`compile.ts`、`inspect.ts` を変えたときは、`bun run check` に加えて実際に録画する。最低限、`assets/desktop-calculator.json` の `run` と、`edit.idleSpeedupMs` を付けた計算機の desktop `session`（`start` → `observe` / `act` を数手 → `stop` → `render`）を行い、書き出した動画を `inspect --video <出力>` して、各コマの操作・マーカー・字幕が一致することを目視する。inspect の時刻のずれと agent-desktop の読み取り失敗は、単体テストでは見つからず実録画で初めて分かった。
- wterm の確認：`skills/headless-demo-recorder/assets/wterm/`、`demo/howto/recording-terminal/`、wterm の版判定を変えたら、`bun run --cwd demo/howto typecheck` と下記の配布確認を行う。導入先の `references/terminal.md` に従い、`assets/browser-wterm.json` で実録画し、入力と実行結果を `inspectSheet` で確認する。
- 外部ツールの版: 版の数字の正本は `skills/headless-demo-recorder/scripts/doctor.ts` の `TOOL_VERSIONS`（README の必要環境は `tests/versions.test.ts` が照合する）。`doctor` は agent-browser / agent-desktop の最新版を照会する。Bun は実行中の版と PTY 対応を検査し、wterm の要件を満たさないときは警告する。agent-browser / agent-desktop の新しい版で上の実録画での確認と `bun run check` を通したら `verified` を上げ、SKILL.md と README の「○○で実測」の記述をその版で確かめ直す。コードが新しい版の挙動に頼るようになったら `min` も上げる（既定の挙動の変更なのでマイナー版）。
- 配布の形での確認: 一時ディレクトリで `npx skills add <リポジトリの絶対パス> --skill headless-demo-recorder -a claude-code -a codex -y` を実行し、`bun .agents/skills/headless-demo-recorder/scripts/cli.ts schema` が `ok:true` を返すことを確かめる。
- リリース: バージョンは `package.json` の `version` だけに書く。利用者から見える変更を含む PR の中で上げ（0.x のあいだは、既定の挙動を変えるならマイナー、修正だけならパッチ）、スカッシュマージ後、タグの作成・push と GitHub Release の作成に明示的な許可を得てから、そのマージコミットへ注釈付きタグ `vX.Y.Z` を打って push する（`git tag -a vX.Y.Z <merge-commit> -m "vX.Y.Z: <PR の件名>"`、`git push origin vX.Y.Z`）。続けて GitHub Release を作る（`gh release create vX.Y.Z --verify-tag --title vX.Y.Z --notes-file <ノート>`）。ノートには概要、既定の挙動の変更と戻し方、変更点、既知の問題、版を固定した導入コマンドを書く（形は v0.3.0 の Release に合わせる）。
  - `npx skills update` はバージョン番号を見ない。スキルフォルダの git ツリーハッシュを既定ブランチと比べるので、`main` へのマージがそのまま既定の導入者に届く。`package.json` だけの変更は届かない。
  - タグは版を固定した導入（`npx skills add https://github.com/53able/headless-demo-recorder/tree/vX.Y.Z/skills/headless-demo-recorder`）に使われる。固定した導入は `skills update` でもそのタグに留まる。

## Boundaries

- Always：編集とローカルの検査（`bun run check`、上の実録画での確認）。
- Ask first（正当だが取り消しにくい。依頼者の明示的な許可を得る。許可はその依頼の範囲に限り、別の依頼に持ち越さない）：
  - コミット、push、PR の作成・更新、マージ、デプロイ、外部への送信、本番データの変更。
  - `package.json` / `bun.lock`（`demo/howto/` のものを含む）の依存の追加・更新。スキル本体は導入先で `bun install` されず、`demo/howto` の依存は同梱する生成物に入るため。
  - タグ `vX.Y.Z` と GitHub Release の作成。版を固定した導入者が参照し続けるため。
- Never：
  - `main` へ直接 push しない。`main` は保護されておらず、push がそのまま `npx skills update` の利用者に届くため。代わりに作業ブランチに積み、許可を得て PR にする。
  - 利用者の実アプリ（Terminal.app を含む）へ、明示の依頼なしに入力しない。誤操作を取り消せないため。例外は上の実録画での確認が使う計算機だけ。ターミナルの録画は wterm の専用シェルで行う（`skills/headless-demo-recorder/references/terminal.md`）。

## Owners

- Spec approver、MCP list owner、Escalation（停止時の問い合わせ先）：53able（リポジトリ所有者）
- High-risk reviewer：53able。次のパスに触れる変更は、行数やリスク判定に関係なくマージ前に人が確認する（path gate）。
  - 実アプリの操作と外部プロセスの実行：`skills/headless-demo-recorder/scripts/` の `appguard.ts`、`validate.ts`、`exec.ts`、`session.ts`、`capture/*`、および `skills/headless-demo-recorder/assets/wterm/server.ts`
  - 依存と検査：`package.json`、`bun.lock`、`demo/howto/package.json`、`demo/howto/bun.lock`、`.github/workflows/*`
  - シェル入力の中継：`skills/headless-demo-recorder/assets/wterm/protocol.ts`、`demo/howto/server.ts`
  - エージェントの運用規則：`AGENTS.md`、`CLAUDE.md`
- パスにかかわらず、秘密情報を疑う代入、動的なコード実行、破壊的なデータ操作、レビュー規則の削除・緩和もマージ前に 53able が確認する。

## When uncertain

推測で進めない。同等に見える2案がある、spec と既存の挙動が矛盾する、取り消せない操作の前、のいずれかでは止まって依頼者に質問する。
