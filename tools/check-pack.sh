#!/usr/bin/env bash
# The package at this commit writes what `make build` writes at this commit, byte for byte, for the
# ordinary build, a pin and both committed fixtures (M09 criterion 2). The package is read from the
# tarball `npm pack` makes, so a file the package would leave out fails here and not at publish.
#   tools/check-pack.sh [<tarball>]   with a tarball, that one is checked rather than a fresh pack:
#                                     the publish job releases the bytes this checked (publish.yml)
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

tgz=${1:-}
if [ -z "$tgz" ]; then
  npm pack ./npm --pack-destination "$work" --silent >/dev/null
  tgz=$(ls "$work"/*.tgz)
fi
tar -xzf "$tgz" -C "$work"
cli="$work/package/lib/cli.js"

pin=11155111:0x00a9f390a6010d045e0d34856048ddd6910d25ba
# check <name> [<variable>=<value> <option> <value>]: the configuration as make build's variable,
# then the same configuration as the package's option.
check() {
  local name=$1 var=${2:-} opts=("${@:3}")
  env -u GW44_PIN -u GW44_CONFIG GW44_OUT="$work/make-$name" ${var:+"$var"} node tools/build.ts >/dev/null
  env -u GW44_PIN -u GW44_CONFIG -u GW44_OUT node "$cli" build --out "$work/pack-$name" "${opts[@]}" >/dev/null
  diff -r "$work/make-$name" "$work/pack-$name"
  echo "same bytes: $name"
}
check plain
check pin GW44_PIN="$pin" --pin "$pin"
for cfg in test/fixtures/gw44.*.json; do
  check "$(basename "$cfg" .json)" GW44_CONFIG="$cfg" --config "$cfg"
done
