#!/usr/bin/env bash
# invariant: the runner's hub, run on the new Mac mini's host, the one machine that reaches every guest: it runs ssh,
# scp and the shell alone, and installs nothing. Usage: `bash hub.sh <bundle> <commit> <base> [on|off] [suite,...]`.
# It reads each guest's cores and load, prepares the guest that keeps the passes, asks it for the plan, prepares the
# guests the plan names, runs each guest's suites in order, and every heavy one under the mini's one lock, taken only
# while the mini's load1 is under 12, so no two heavy runs share the mini. It gathers the results on the keeping guest,
# which records them and prints the report; the hub exits with the gate's exit.
set -u -o pipefail
bundle=$1 sha=$2 base=$3 cache=${4:-on} only=${5:-}
LINUX="tmp-bench4 tmp-bench3 development-linux-mini"
MAC=tmp-desktop1-build
KEEPER=tmp-bench3
LOCK=/tmp/spwn-heavy-run.lock
HERE=$(cd "$(dirname "$0")" && pwd)
R=$(mktemp -d /tmp/spwn-runner-XXXXXX)
began=$(date +%s)

shell_of() { [ "$1" = "$MAC" ] && echo "zsh -lc" || echo "zsh -ic"; }
on() { h=$1; shift; ssh -n -o BatchMode=yes -o ConnectTimeout=20 "$h" "$(shell_of "$h") 'bash /tmp/spwn-runner-guest.sh $*'"; }
classes_of() {
  case $1 in
  tmp-bench3 | tmp-bench4) echo linux-any+linux-marked ;;
  "$MAC") echo macos-marked ;;
  *) echo linux-any ;;
  esac
}
say() { echo "hub $(($(date +%s) - began))s: $*"; }

held=0
release() { if [ $held = 1 ]; then rm -rf "$LOCK"; held=0; fi; }
trap 'release; rm -rf "$R"' EXIT
take() {
  waited=0
  while true; do
    set -- $(sysctl -n vm.loadavg)
    if [ "${2%%[.,]*}" -lt 12 ] && mkdir "$LOCK" 2> /dev/null; then echo $$ > "$LOCK/pid"; held=1; return 0; fi
    [ $waited -ge 3600 ] && return 1
    sleep 10
    waited=$((waited + 10))
  done
}

hosts=""
for h in $LINUX $MAC; do
  scp -q "$HERE/guest.sh" "$h:/tmp/spwn-runner-guest.sh" || { say "$h unreachable, left out"; continue; }
  load=$(on "$h" load | tail -n1) || continue
  hosts="$hosts${hosts:+,}$h:$load:$(classes_of "$h")"
done
say "hosts $hosts"

scp -q "$bundle" "$KEEPER:/tmp/spwn-runner.bundle" && on $KEEPER prepare "$sha" "$base" | tail -n1 || { say "the keeper could not be prepared"; exit 2; }
on $KEEPER plan "$cache" "$hosts" "$only" > "$R/plan.txt" || { say "no plan"; exit 2; }
cat "$R/plan.txt"

run_host() {
  h=$1
  trap release EXIT
  if [ "$h" != $KEEPER ]; then
    scp -q "$bundle" "$h:/tmp/spwn-runner.bundle" && on "$h" prepare "$sha" "$base" | tail -n1 || { say "$h not prepared"; return 1; }
  fi
  if [ "$h" = "$MAC" ]; then
    on $KEEPER door && scp -q "$KEEPER:/tmp/spwn-runner-door.tgz" "$R/door.tgz" && scp -q "$R/door.tgz" "$h:/tmp/spwn-runner-door.tgz" || say "no door for $h"
  fi
  grep "^run $h " "$R/plan.txt" | while read -r _ _ suite heavy; do
    if [ "$heavy" = 1 ]; then take || { say "$suite: the mini stayed busy, not run"; continue; }; fi
    say "$h $suite start"
    on "$h" job "$suite" "$cache" | tail -n1
    release
    scp -q "$h:spwn-runner/results/$suite.json" "$R/$suite.json"
    scp -q "$h:spwn-runner/results/$suite.log" "$R/$suite.log"
    say "$h $suite end"
  done
}

for h in $(grep '^run ' "$R/plan.txt" | cut -d' ' -f2 | sort -u); do
  run_host "$h" > "$R/$h.hub.log" 2>&1 &
done
wait
cat "$R"/*.hub.log 2> /dev/null

ssh -o BatchMode=yes "$KEEPER" "rm -rf /tmp/spwn-runner-results && mkdir -p /tmp/spwn-runner-results"
scp -q "$R/plan.txt" "$R"/*.json "$KEEPER:/tmp/spwn-runner-results/" 2> /dev/null
on $KEEPER record
on $KEEPER report
gate=$?
mkdir -p /tmp/spwn-runner-logs && cp "$R"/*.log "$R/plan.txt" /tmp/spwn-runner-logs/ 2> /dev/null
say "done, gate=$gate, logs in /tmp/spwn-runner-logs"
exit $gate
