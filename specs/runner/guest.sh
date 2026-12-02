#!/usr/bin/env bash
# invariant: the runner's half on one guest, run by the hub as `bash /tmp/spwn-runner-guest.sh <verb> ...` inside the
# guest's login shell. Its clone is ~/spwn-runner/clone, made from the bundle the hub copied to /tmp/spwn-runner.bundle,
# at the commit asked, with the base ref the ratchet reads, the toolchain's packages and pnpm's install; the kept passes
# are ~/.cache/spwn-tests on the guest that keeps them. Every verb prints what it read, and exits with what it ran.
set -u
export PATH="$HOME/.local/opt/bun/1.4.5:$HOME/.local/bin:$PATH"
W="$HOME/spwn-runner"
C="$W/clone"
OUT="$W/results"
PACKAGES="$HOME/.local/opt/jterrazz-packages/cdbad656-4382d2f3"
verb=${1:-}
shift || true

reset_clone() {
  git -C "$C" reset -q --hard && git -C "$C" clean -fdxq -e node_modules -e /.artifacts/packages -e /.artifacts/door/target
}

case "$verb" in
load)
  if [ "$(uname -s)" = Darwin ]; then
    set -- $(sysctl -n vm.loadavg)
    echo "$(sysctl -n hw.ncpu):${2/,/.}"
  else
    read -r one _ < /proc/loadavg
    echo "$(nproc):$one"
  fi
  ;;
prepare)
  sha=$1 base=$2
  mkdir -p "$W"
  if [ ! -d "$C/.git" ]; then git init -q "$C" || exit 1; fi
  git -C "$C" fetch -q /tmp/spwn-runner.bundle '+refs/*:refs/bundle/*' && git -C "$C" checkout -q --detach "$sha" || exit 1
  git -C "$C" update-ref refs/remotes/origin/rework/skeleton "$base" || exit 1
  reset_clone || exit 1
  mkdir -p "$C/.artifacts/packages" && cp "$PACKAGES"/*.tgz "$C/.artifacts/packages/" || exit 1
  (cd "$C" && corepack pnpm install --frozen-lockfile > "$W/install.log" 2>&1) || { echo "install=1"; exit 1; }
  if [ "$(uname -s)" = Linux ] && ! pgrep -x Xvfb > /dev/null; then (Xvfb :99 -screen 0 1920x1080x24 > /dev/null 2>&1 &); fi
  rm -rf "$OUT" && mkdir -p "$OUT"
  echo "prepared $(git -C "$C" log --oneline -n1) bun=$(bun --revision)"
  ;;
plan)
  cd "$C" && bun specs/runner/__setup__/run.ts plan --store "$HOME/.cache/spwn-tests" --cache "$1" --hosts "$2" ${3:+--only "$3"}
  ;;
job)
  suite=$1 cache=$2
  cd "$C" || exit 1
  export DISPLAY=:99
  if [ "$suite" = mac ]; then
    reset_clone && mkdir -p .artifacts/door && tar -xzf /tmp/spwn-runner-door.tgz -C .artifacts/door || exit 1
    set -- --clean off
  else
    set --
  fi
  if [ -e /var/lock/heavy-run ]; then
    flock -s -w 600 /var/lock/heavy-run bun specs/runner/__setup__/run.ts job "$suite" --out "$OUT" --cache "$cache" "$@"
  else
    bun specs/runner/__setup__/run.ts job "$suite" --out "$OUT" --cache "$cache" "$@"
  fi
  ;;
door)
  cd "$C" && reset_clone && make door > "$W/door.log" 2>&1 && tar -czf /tmp/spwn-runner-door.tgz -C .artifacts/door shipped
  ;;
record)
  cd "$C" && bun specs/runner/__setup__/run.ts record --store "$HOME/.cache/spwn-tests" /tmp/spwn-runner-results/*.json
  ;;
report)
  cd "$C" && bun specs/runner/__setup__/run.ts report /tmp/spwn-runner-results/plan.txt /tmp/spwn-runner-results/*.json
  ;;
*)
  echo "refused: the verb is load, prepare, plan, job, door, record or report" >&2
  exit 2
  ;;
esac
