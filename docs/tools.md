# ツールの利用ガイド

## 承認済み MCP サーバー

なし。このリポジトリの開発に MCP は要らない。追加するときは、ソースと description を読み、用途と権限を Owners（AGENTS.md）に承認してもらってからこの表に足す。

## CLI

| ツール | 用途 | 版の正本 |
| --- | --- | --- |
| bun | CLI の実行、`bun run check`、wterm のサーバー（1.3.5 以上） | `scripts/doctor.ts` の `TOOL_VERSIONS` |
| agent-browser | browser ソースの操作と録画 | 同上 |
| agent-desktop | desktop ソースの操作 | 同上 |
| openscreen | desktop の録画、書き出し | — |
| ffmpeg / ffprobe | 動画の加工・検査 | — |
| gh | PR・タグ・Release。push・PR 作成・Release は人の指示でだけ行う | — |

導入状態は `bun skills/headless-demo-recorder/scripts/cli.ts doctor` で確かめる。
