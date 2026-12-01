#!/bin/bash
# The measures of the trial, the Go of the tree against the slice on Bun, on the host that runs it.
# usage: IDLE=300 bash measure/measure.sh    from spike-bun/, with go and bun on the PATH; writes out/measure/summary.txt
set -u
HERE=$(cd "$(dirname "$0")/.." && pwd)
TREE=$(cd "$HERE/.." && pwd)
OUT=$HERE/.artifacts/measure
IDLE=${IDLE:-300}
TMP=$(cd /tmp && pwd -P)/spike-bun-$$
H=$TMP/home
B=$TMP/engine
rm -rf "$OUT"; mkdir -p "$OUT" "$B"; mkdir -m 700 "$H"
S=$OUT/summary.txt
say() { echo "$*" | tee -a "$S"; }
ms() { perl -MTime::HiRes=time -e 'printf "%d\n", time*1000'; }
timed() { local name=$1; shift; local from; from=$(ms); "$@" > "$OUT/$name.log" 2>&1; local exit=$?; say "$name: exit=$exit wall_ms=$(( $(ms) - from ))"; }
size() { say "size $1: $(wc -c < "$2" | tr -d ' ') bytes"; }
rss() { ps -o rss= -p "$1" | tr -d ' '; }
cd "$HERE"

say "host: $(uname -sm), $(getconf _NPROCESSORS_ONLN) cpus, load $(uptime | sed 's/.*load average[s]*: //')"
say "versions: $(go version | cut -d' ' -f3), bun $(bun --version), commit $(git -C "$TREE" log -1 --format=%h)"

say "== build"
case $(uname -s) in Darwin) own=darwin; other=linux;; *) own=linux; other=darwin;; esac
timed go-build-cold env GOCACHE="$TMP/spike-bun-gocache" GOFLAGS=-buildvcs=false go build -C "$TREE" -o "$OUT/go-spwn" ./app/cli
timed go-build-warm env GOCACHE="$TMP/spike-bun-gocache" GOFLAGS=-buildvcs=false go build -C "$TREE" -o "$OUT/go-spwn" ./app/cli
timed go-build-stripped env GOCACHE="$TMP/spike-bun-gocache" GOFLAGS=-buildvcs=false go build -C "$TREE" -ldflags='-s -w' -o "$OUT/go-spwn-stripped" ./app/cli
timed go-build-cross env GOCACHE="$TMP/spike-bun-gocache" GOFLAGS=-buildvcs=false GOOS=$other GOARCH=arm64 CGO_ENABLED=0 go build -C "$TREE" -o "$OUT/go-spwn-$other" ./app/cli
timed go-build-hello go build -C "$HERE/measure/hello" -o "$OUT/go-hello" .
timed bun-build-engine bun build --compile --minify app/engine/main.ts --outfile "$OUT/bun-engine"
timed bun-build-cli bun build --compile --minify app/cli/main.ts --outfile "$OUT/bun-spwn"
timed bun-build-cli-bytecode bun build --compile --minify --bytecode app/cli/main.ts --outfile "$OUT/bun-spwn-bytecode"
timed bun-build-cross bun build --compile --minify --target=bun-$other-arm64 app/cli/main.ts --outfile "$OUT/bun-spwn-$other"
timed bun-build-hello bun build --compile --minify measure/hello.ts --outfile "$OUT/bun-hello"
timed bun-build-cold bun build --compile measure/cold.ts --outfile "$OUT/cold"
timed bun-build-load bun build --compile measure/load.ts --outfile "$OUT/load"
timed bun-bundle-js bun build --minify --target=bun app/engine/main.ts --outfile "$OUT/engine.js"
for built in go-spwn go-spwn-stripped go-spwn-$other go-hello bun-engine bun-spwn bun-spwn-bytecode bun-spwn-$other bun-hello engine.js; do
  [ -f "$OUT/$built" ] && size "$built" "$OUT/$built"
done

say "== tests"
timed bun-test bun test specs
say "bun tests: $(grep -E '^ *[0-9]+ (pass|fail)' "$OUT/bun-test.log" | tr -s ' \n' ' ')"
timed go-test-slice env GOCACHE="$TMP/spike-bun-gocache" GOFLAGS=-buildvcs=false go test -C "$TREE" -count=1 ./core/kernel/command/... ./core/kernel/call/... ./core/kernel/confirmation/... ./core/kernel/failure/... ./extensions/automations/...
timed go-test-slice-warm env GOCACHE="$TMP/spike-bun-gocache" GOFLAGS=-buildvcs=false go test -C "$TREE" -count=1 ./core/kernel/command/... ./core/kernel/call/... ./core/kernel/confirmation/... ./core/kernel/failure/... ./extensions/automations/...

say "== lines"
lines() { find "$@" -type f \( -name '*.go' -o -name '*.ts' \) -print0 | xargs -0 cat | wc -l | tr -d ' '; }
say "bun slice source: $(lines "$HERE/app" "$HERE/core" "$HERE/extensions") lines; tests: $(lines "$HERE/specs") lines"
gos() { ( cd "$TREE" && find core/kernel/command core/kernel/call core/kernel/confirmation core/kernel/failure extensions/automations -name '*.go' "$@" -print0 | xargs -0 cat | wc -l | tr -d ' ' ); }
say "go same bricks (whole, the slice ports part of each): source $(gos -not -name '*_test.go') lines; tests $(gos -name '*_test.go') lines"

say "== floor: the least program"
"$OUT/go-hello" stay & gh=$!; "$OUT/bun-hello" stay & bh=$!; sleep 5
say "rss hello: go $(rss $gh) kB, bun $(rss $bh) kB"; kill $gh $bh
say "cold go-hello: $("$OUT/cold" 50 "$OUT/go-hello")"
say "cold bun-hello: $("$OUT/cold" 50 "$OUT/bun-hello")"

say "== engines"
mkdir -m 700 -p "$H/.local/bin" "$H/.ssh" "$H/app/Spwn Next.app/Contents/Resources/bin"
printf '#!/bin/sh\nprintf "%%s\\n" %s\n' "'{\"macs\":[{\"name\":\"this\",\"this_mac\":true,\"vms\":[]}]}'" > "$H/.local/bin/station"; chmod 700 "$H/.local/bin/station"
GO="$H/app/Spwn Next.app/Contents/Resources/bin/spwn-next"; cp "$OUT/go-spwn" "$GO"
ENVI=(env -i "HOME=$H" LANG=en_US.UTF-8 PATH=/usr/bin:/bin:/usr/sbin:/sbin)
mkfifo "$TMP/spike-bun-stdin"; exec 3<>"$TMP/spike-bun-stdin"
( cd / && exec "${ENVI[@]}" "$GO" internal engine < "$TMP/spike-bun-stdin" > "$OUT/go-engine.log" 2>&1 3>&- ) & ge=$!
( cd "$B" && exec "${ENVI[@]}" "$OUT/bun-engine" "$B" > "$OUT/bun-engine.log" 2>&1 ) & be=$!
sleep 5
gsock=$(find "$H" -name engine.sock 2>/dev/null | head -1)
say "go engine: pid $ge socket ${gsock:-none}; bun engine: pid $be socket $(ls "$B/engine.sock" 2>/dev/null)"
say "rss at start: go $(rss $ge) kB, bun $(rss $be) kB"
gos1() { ( cd / && "${ENVI[@]}" "$GO" status ); }
say "go status says: $(gos1 2>&1 | head -3 | tr '\n' ' ' | cut -c1-160)"
say "bun status says: $(SPWN_FOLDER=$B "$OUT/bun-spwn" status 2>&1 | cut -c1-160)"
say "cold go cli (status): $(cd / && "$OUT/cold" 50 "${ENVI[@]}" "$GO" status)"
say "cold go cli (status --json): $(cd / && "$OUT/cold" 50 "${ENVI[@]}" "$GO" status --json)"
say "cold bun cli (status): $(SPWN_FOLDER=$B "$OUT/cold" 50 "$OUT/bun-spwn" status)"
say "cold bun cli bytecode (status): $(SPWN_FOLDER=$B "$OUT/cold" 50 "$OUT/bun-spwn-bytecode" status)"
say "rss after the cold runs: go $(rss $ge) kB, bun $(rss $be) kB"
say "idle for $IDLE s"
sleep "$IDLE"
say "rss idle after $IDLE s: go $(rss $ge) kB, bun $(rss $be) kB"
for one in go bun; do
  if [ $one = go ]; then sock=$gsock; pid=$ge; else sock=$B/engine.sock; pid=$be; fi
  [ -S "$sock" ] || { say "load $one: no socket"; continue; }
  "$OUT/load" "$sock" 100 30 > "$OUT/load-$one.log" 2>&1 & lp=$!
  most=0; while kill -0 $lp 2>/dev/null; do now=$(rss $pid); [ "${now:-0}" -gt "$most" ] && most=$now; sleep 1; done
  say "load $one, 100 calls a second for 30 s: $(cat "$OUT/load-$one.log"); rss most $most kB, after $(rss $pid) kB; cpu time $(ps -o time= -p $pid | tr -d ' ') $([ -r /proc/$pid/stat ] && awk '{printf "(%d ticks of 10 ms)", $14+$15}' /proc/$pid/stat)"
done
sleep 30
say "rss 30 s after the load: go $(rss $ge) kB, bun $(rss $be) kB"
kill $be; exec 3>&-; kill $ge 2>/dev/null; rm -f "$TMP/spike-bun-stdin"
sleep 1
say "left behind: $(find "$B" "$H" -type f 2>/dev/null | wc -l | tr -d ' ') files under the two throwaway folders"
rm -rf "$TMP"
say "done"
