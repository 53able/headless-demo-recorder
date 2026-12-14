# ツールの利用ガイド

## 承認済み MCP サーバー

なし。このリポジトリの開発に MCP は要らない。追加するときは、ソースと description を読み、用途と権限を MCP list owner（AGENTS.md の Owners）に承認してもらってからこの表に足す。

## CLI

| ツール | 用途 | 版の正本 |
| --- | --- | --- |
| bun | CLI の実行、`bun run check`、wterm のサーバー | `scripts/doctor.ts` の `TOOL_VERSIONS` |
| agent-browser | browser ソースの操作と録画 | 同上 |
| agent-desktop | desktop ソースの操作 | 同上 |
| openscreen | desktop の録画、書き出し | — |
| ffmpeg / ffprobe | 動画の加工・検査 | — |
| gh | PR・タグ・Release。いずれも依頼者の許可を得てから行う（AGENTS.md の Boundaries） | — |

導入状態は `bun skills/headless-demo-recorder/scripts/cli.ts doctor` で確かめる。
