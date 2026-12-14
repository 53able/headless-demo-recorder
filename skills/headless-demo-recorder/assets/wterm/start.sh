#!/bin/sh
set -eu

template_dir=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
exec bun "$template_dir/server.ts" "$PWD"
