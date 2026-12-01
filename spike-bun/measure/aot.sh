#!/bin/bash
# value: the same slice built ahead of time by a Bun that has `--aot`, measured as measure.sh measures the others.
# usage: AOT=<path to that bun> IDLE=300 bash measure/aot.sh    after measure.sh, whose `cold` and `load` it runs
set -u
HERE=$(cd "$(dirname "$0")/.." && pwd)
OUT=$HERE/.artifacts/measure
IDLE=${IDLE:-300}
B=$(cd /tmp && pwd -P)/spike-bun-aot-$$
mkdir -p "$B"
S=$OUT/summary-aot.txt; : > "$S"
say() { echo "$*" | tee -a "$S"; }
ms() { perl -MTime::HiRes=time -e 'printf "%d\n", time*1000'; }
timed() { local name=$1; shift; local from; from=$(ms); "$@" > "$OUT/$name.log" 2>&1; local exit=$?; say "$name: exit=$exit wall_ms=$(( $(ms) - from ))"; }
rss() { ps -o rss= -p "$1" | tr -d ' '; }
cd "$HERE"
say "host: $(uname -sm), load $(uptime | sed 's/.*load average[s]*: //'); bun $("$AOT" --version) $("$AOT" --revision)"
timed aot-build-engine "$AOT" build --compile --aot app/engine/main.ts --outfile "$OUT/aot-engine"
timed aot-build-cli "$AOT" build --compile --aot app/cli/main.ts --outfile "$OUT/aot-spwn"
timed aot-build-engine-trim "$AOT" build --compile --aot --trim app/engine/main.ts --outfile "$OUT/aot-engine-trim"
timed aot-build-cli-trim "$AOT" build --compile --aot --trim app/cli/main.ts --outfile "$OUT/aot-spwn-trim"
timed aot-build-hello-trim "$AOT" build --compile --aot --trim measure/hello.ts --outfile "$OUT/aot-hello-trim"
timed jit-build-engine "$AOT" build --compile --minify app/engine/main.ts --outfile "$OUT/jit-engine"
timed jit-build-engine-trim "$AOT" build --compile --minify --trim app/engine/main.ts --outfile "$OUT/jit-engine-trim"
timed jit-build-cli-trim "$AOT" build --compile --minify --trim app/cli/main.ts --outfile "$OUT/jit-spwn-trim"
timed aot-explain "$AOT" build --compile --aot --explain app/engine/main.ts --outfile "$OUT/aot-engine-explained"
for built in aot-engine aot-spwn aot-engine-trim aot-spwn-trim aot-hello-trim jit-engine jit-engine-trim jit-spwn-trim; do
  [ -f "$OUT/$built" ] && say "size $built: $(wc -c < "$OUT/$built" | tr -d ' ') bytes"
done
say "cold aot-hello-trim: $("$OUT/cold" 50 "$OUT/aot-hello-trim")"
for engine in aot-engine aot-engine-trim jit-engine-trim; do
  [ -x "$OUT/$engine" ] || { say "$engine: not built"; continue; }
  rm -rf "$B"; mkdir -p "$B"
  ( cd "$B" && exec env -i "HOME=$B" PATH=/usr/bin:/bin "$OUT/$engine" "$B" > "$OUT/$engine.log" 2>&1 ) & pid=$!
  sleep 5
  say "$engine: rss at start $(rss $pid) kB; status says $(SPWN_FOLDER=$B "$OUT/${engine/engine/spwn}" status 2>&1 | cut -c1-80)"
  say "$engine: cold cli: $(SPWN_FOLDER=$B "$OUT/cold" 50 "$OUT/${engine/engine/spwn}" status)"
  [ "$engine" = aot-engine-trim ] && { say "idle for $IDLE s"; sleep "$IDLE"; say "$engine: rss idle after $IDLE s $(rss $pid) kB"; }
  "$OUT/load" "$B/engine.sock" 100 30 > "$OUT/load-$engine.log" 2>&1 & lp=$!
  most=0; while kill -0 $lp 2>/dev/null; do now=$(rss $pid); [ "${now:-0}" -gt "$most" ] && most=$now; sleep 1; done
  say "$engine: load 100 calls a second for 30 s: $(cat "$OUT/load-$engine.log"); rss most $most kB, after $(rss $pid) kB; cpu time $(ps -o time= -p $pid | tr -d ' ')"
  kill $pid; sleep 1
done
rm -rf "$B"
say "done"
