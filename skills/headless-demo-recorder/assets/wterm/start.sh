#!/bin/sh
set -eu

if ! bun -e 'process.exit(typeof Bun.Terminal === "function" ? 0 : 1)'; then
  printf '%s\n' 'wterm recording requires Bun 1.3.5 or later with PTY support.' >&2
  exit 1
fi

# Only the temporary copy receives node_modules.
template_dir=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
project_dir=$PWD
work=$(mktemp -d)
server_pid=
cleanup() {
  if [ -n "$server_pid" ]; then
    kill "$server_pid" 2>/dev/null || true
    wait "$server_pid" 2>/dev/null || true
  fi
  rm -rf -- "$work"
}
trap cleanup EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM
printf 'wterm temporary directory: %s\n' "$work" >&2

cp -R "$template_dir/." "$work/"
bun install --cwd "$work" --frozen-lockfile --ignore-scripts >&2
cd "$work"
bun server.ts "$project_dir" &
server_pid=$!
wait "$server_pid"
