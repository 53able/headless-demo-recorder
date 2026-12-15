# 001-wterm-recording
Ticket: https://github.com/53able/headless-demo-recorder/pull/14

## Goal
CLI と TUI のデモを、利用者の実ターミナルに入力せずに録画できるようにする。録画専用のシェルを [wterm](https://github.com/vercel-labs/wterm) で表示し、browser ソースで撮影する。

## Constraints
- 配布スキルに wterm のビルド済みファイルとライセンスを同梱する。導入先でのパッケージ展開やレジストリ通信を要しない。
- wterm に必要な Bun の最低版は `scripts/doctor.ts` の `TOOL_VERSIONS` に定義する。
- Terminal.app 自体の UI が指定された場合は、従来の desktop の手順を使う。

## Acceptance Criteria
- CLI や TUI の録画依頼では、スキルが専用シェルを browser ソースで録る手順（`references/terminal.md`）に案内する。
- `doctor` は実行中の Bun の版と PTY 対応を検査する。wterm の要件を満たさない場合は警告し、他の録画は続行できる。
- Bun が最低版より古い場合や PTY を確保できない場合は、録画サーバーが URL を表示する前に停止する。
- Host が起動時のアドレスと異なる場合、Origin が異なる場合、トークンが一致しない場合は、それぞれシェルへの接続を拒否する。
- 端末はシェルの最初の出力まで入力を無効にする。接続に失敗した場合や切断した場合は、画面に理由を表示して入力欄を取り除く。
- 端末の入力とリサイズは受信時に検証し、不正なメッセージがほかの接続に影響しないようにする。

## Out of Scope
- `scripts/capture/`、`render.ts`、`compile.ts` の変更
- Terminal.app を desktop で録る手順の変更

## Success signal
配布の形で導入したスキルから、依存パッケージを展開せずに録画サーバーを起動でき、書き出した動画にコマンドの入力と実行結果が映る。
