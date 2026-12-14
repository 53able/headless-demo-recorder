# 用語集

型と制約の正本は `skills/headless-demo-recorder/scripts/types.ts`。ここには語の意味だけを書く。

- **scenario**：1本の録画の入力 JSON。`source`・`steps`・`edit`・`output` を持つ。
- **source**：録画対象。`browser`（agent-browser で操作し録画）、`desktop`（agent-desktop で macOS アプリを操作し openscreen で録画）、`file`（録画済みの動画に後から編集を足す）。
- **step**：scenario の1手の操作。実行時に操作ログ（action event）を1件残す。
- **action event / 操作ログ**：`{ tMs, kind, rect, point, caption, redact }`。動画上の時刻と対象要素の矩形。ズーム・マーカー・字幕・ぼかしはすべてここから作る。
- **run**：scenario を最初から最後まで一括で実行・録画・書き出しする。
- **session**：録画を開いたまま `observe` / `act` を1手ずつ行い、`stop` → `render` で書き出す。
- **composition**：複数の scenario の録画を、`single` / `side-by-side` のシーンで1本に結合する。
- **compile**：操作ログから zoom / annotation / speed の各 region とマーカーを作る段階（`compile.ts`）。
- **render**：openscreen export で MP4 / GIF を書き出す段階。軽量版 `*.light.mp4` も必ず出す。
- **inspect**：書き出した動画のコマを並べた確認用シート。実録画での確認に使う。
- **marker**：操作した要素に焼き込む黄色のリング。既定で有効。
- **redact**：`redact: true` の要素にかけるぼかし。
- **idle speedup**：操作のない区間を早送りする編集（`edit.idleSpeedupMs`）。
- **appguard / `--allow-app`**：desktop で操作してよいアプリの制限。既定外のアプリは `--allow-app` で明示したときだけ許す。
- **`--allow-origin`**：browser で操作してよいオリジンの許可。
- **wterm 録画**：ターミナルを、録画専用シェルにつないだブラウザ上の端末（wterm）として browser ソースで録る方式。利用者の実ターミナルには入力しない。
