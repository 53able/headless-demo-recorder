# 実装と検証

1. 開発用に固定した wterm から配布用ファイルを生成する。ライセンスを添え、生成手順を記録する。
2. 録画時のインストールと一時コピーを削除する。サーバー起動前に Bun の版と PTY を検査する。
3. Bun の版を README と照合し、テストと型検査を実行する。
4. 一時ディレクトリにスキルを導入し、依存パッケージを展開せずに起動する。入力と実行結果を実録画で確認する。旧版の拒否と切断時の表示も確認する。

クライアントを更新する場合はリポジトリのルートで次を実行し、生成された `client.js` と `client.css` をソースと一緒に更新する。現在の配布物は `demo/howto/bun.lock` で固定した `@wterm/dom` と `@wterm/core`（0.5.7）を使用し、両パッケージ共通の Apache 2.0 ライセンスを `wterm.LICENSE` に同梱している。

```sh
bun install --cwd demo/howto --frozen-lockfile --ignore-scripts
bun run --cwd demo/howto build:recording-terminal
bun run --cwd demo/howto typecheck
```
