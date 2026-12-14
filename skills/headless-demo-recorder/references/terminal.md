# ターミナルを wterm で録る

[WTerm](https://github.com/vercel-labs/wterm) をブラウザに表示し、Bun の疑似端末（PTY）につないで録る。手順が決まっていれば `run`、出力を見ながら進めるなら [session](session.md) を使う。

**入力はこの Mac で実行される。** 実行予定のコマンドを事前に利用者に示し、依頼の範囲でのみ実行する。`check` はコマンドの内容を検査せず、`--allow-origin` はシェルの通信を制限しない。入力欄と表示位置が異なるため、`redact` で端末の表示は隠せない。秘密情報を入力・出力しない。

## 起動と下見

`doctor` の後、撮影するプロジェクトのルートで次を実行する。`<skill-dir>` はスキルの実際のパスに置き換える。録画専用の一時コピーにだけ固定版のパッケージを展開する。取得できない場合は理由を伝え、利用者の端末に切り替えない。

```sh
work=$(mktemp -d) &&
  cp -R "<skill-dir>/assets/wterm" "$work/" &&
  bun install --cwd "$work/wterm" --frozen-lockfile --ignore-scripts &&
  bun "$work/wterm/server.ts" "$PWD"
```

- 起動プロセスを保持し、表示された `http://127.0.0.1:<port>/?token=…` を使う。ポートとトークンは起動ごとに変わる。停止するまでこの URL でシェルに接続できるため、URL やシナリオを共有しない。
- 通常のブラウザの下見で `snapshot`（`-i` なし）に `demo $` が出ることを確認し、下見を閉じる。接続ごとに新しい `zsh -f` が起動する。ユーザーのシェル設定は読み込まず、環境変数は PATH・HOME と端末用の設定に絞っている。ファイルは実際のプロジェクトと共有する。
- 録画開始時にページが開き直される。下見の状態は引き継がれないので、必要な準備操作は録画の手に含める。

## 録画と終了

1. `assets/browser-wterm.json` をプロジェクトに写し、`source.url` をトークンを含む起動時の URL に、コマンドと出力先を依頼に合わせて変更する。`check` と `run`（または `session start`）には同じ URL のオリジンを `--allow-origin http://127.0.0.1:<port>` で渡す。
2. コマンドは `#terminal textarea` に改行なしで1行ずつ `fill` し、別の手で `press Enter` する。入力用の textarea は表示中の文字と位置が異なるため、例のとおりズームとマーカーを切る。TUI の選択には矢印キーなどを `press` する。
3. 出力が出そろうまで `waitMs` を取る。所要時間が読めなければ `session observe <project-dir> --screenshot` で画面を確認してから次の手に進む。書き出し後は `inspectSheet` で入力と実行結果、パスや秘密情報の映り込みを確認する。
4. 録画終了時や失敗時には、開いた録画セッションを閉じ、起動したサーバーを Ctrl-C で止める。作成した一時コピーを片付ける。
