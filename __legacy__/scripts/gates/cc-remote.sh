#!/bin/bash
# invariant: STEPS is the gate's only step list, in the order the steps run: ONLY selects from it, every step it names prints one STEP line (name, exit, seconds), and cc-verdict.py judges the stage line each one prints.
STEPS="GOFMT VET LINT MAKELINT ROOTLINT ARCH GEN GOTEST RACE BUILD STORIES"
# invariant: EARLY is the head of STEPS: the steps that refuse a change cheapest, none behind the story slot. The heavy tier runs them all, then stops when one is red: the later steps are not run and the verdict names them. A red later step stops nothing, since a FLAKE is only judged on a commit whose every step ran.
EARLY="GOFMT VET LINT MAKELINT ROOTLINT ARCH"
pick(){ local s k; SEL=
  for s in ${1//,/ }; do
    case $s in DRIFT) s=GEN ;; 1) s=STORIES ;; STATIC) s="GOFMT VET LINT" ;; GOTEST) s="ARCH GOTEST" ;; esac
    for k in $s; do
      case " $STEPS " in *" $k "*) SEL="$SEL $k" ;; *) echo "unknown step $k: ONLY takes $STEPS (STATIC is GOFMT,VET,LINT; DRIFT is GEN; 1 is STORIES; GOTEST brings ARCH)" >&2; return 2 ;; esac
    done
  done
  SEL=${SEL# }
}
if [ "${1:-}" = --steps ]; then pick "${2:-}" || exit 2; echo "${SEL:-$STEPS}"; exit 0; fi
export PATH=$HOME/.local/bin:$PATH; eval "$(mise activate bash --shims)"
L=$1; B=$2; sha=$3; n=$4; shift 4; FILTERS=("$@")
R=${CC_HOME:-$HOME}; W=${CC_WORK:?CC_WORK is the folder of the clones}; NS=; RUNTMP=
pick "${ONLY:-}" || exit 2
# invariant: a child never inherits a lock's descriptor (3 to 9: flock's own, the story and cheap slots, the heavy-run lock): an orphaned fixture server that did kept the lock held for 70 min and starved a cold gate (2026-11-21).
nl(){ "$@" 3>&- 4>&- 5>&- 6>&- 7>&- 8>&- 9>&-; }
# value: a STEP line is "STEP <name> <exit> <seconds>", the seconds to a tenth; the waits and the setup (LOCK-WAIT, NPMCI, CLONE, SLOT-WAIT) have theirs too, so a step's seconds never hold a wait.
now(){ local t=${EPOCHREALTIME/[.,]/}; echo $((t/100000)); }
row(){ echo "STEP $1 $2 $(($3/10)).$(($3%10))"; }
timed(){ local s=$1 t rc; shift; t=$(now); "$@"; rc=$?; row "$s" $rc $(($(now)-t)); return $rc; }
WT=
trap 'cd ~; [ -n "$WT" ] && rm -rf "${WT:?}"; [ -n "$RUNTMP" ] && rm -rf "${RUNTMP:?}"' EXIT
heavy_lock(){ $HOME/.local/bin/heavy-run-wait; exec 9>/var/lock/heavy-run; flock -w 3600 -s 9; }
if [ -n "$CC_SHARED" ]; then
  timed LOCK-WAIT heavy_lock || { echo "HEAVY-RUN lock not shared within 60 min"; exit 85; }
  RUNTMP=/tmp/sp-$L-$$; export TMPDIR=$RUNTMP; mkdir -p "$TMPDIR"; NS=netns-run
fi
want(){ [ -z "$SEL" ] && return 0; case " $SEL " in *" $1 "*) return 0 ;; esac; return 1; }
tier(){ [ -z "$CHEAP" ] && return 0; case $1 in GOFMT | VET | LINT | MAKELINT | ROOTLINT | BUILD) return 0 ;; esac; return 1; }
# invariant: STORIES runs the binary BUILD makes, so selecting STORIES alone builds it first.
run(){ tier "$1" || return 1; want "$1" && return 0; [ "$1" = BUILD ] && want STORIES; }
take_cheap(){ local w=0 k
  while :; do
    for k in 1 2 3 4; do exec 7>/tmp/cheap-slot-$k; flock -n 7 && { CK=$k; echo "CHEAP-SLOT $k taken"; return 0; }; exec 7>&-; done
    [ $w -ge 180 ] && { echo "CHEAP-SLOT: all 4 held for 60 min"; exit 83; }
    [ $((w % 3)) = 0 ] && echo "CHEAP-SLOT: all 4 held, waiting $(date +%T)"
    w=$((w+1)); command sleep 20
  done
}
# invariant: GEN through STORIES (and only those) sit behind a VM-wide slot (2 holders: /tmp/story-slot-{1,2}, flock on fd 8), taken once and held to the end of STORIES; a free slot is taken only while the VM's load is under STORY_SLOT_MAX_LOAD, and past STORY_SLOT_LOAD_WAIT seconds of a loaded VM the run proceeds with a logged line.
SLOTTED="GEN GOTEST RACE STORIES"
take_slot(){ [ -n "$got" ] && return 0; local P=${SLOT_POLL:-20} w=0 k l ml=${STORY_SLOT_MAX_LOAD:-$((2*$(nproc)))} b=
  while :; do
    for k in 1 2; do
      exec 8>/tmp/story-slot-$k
      if flock -n 8; then
        l=$(awk '{print int($1)}' /proc/loadavg)
        if [ "$l" -lt "$ml" ]; then got=$k; echo "STORY-SLOT $got taken"; return 0; fi
        [ -z "$b" ] && b=$SECONDS
        if [ $((SECONDS-b)) -ge ${STORY_SLOT_LOAD_WAIT:-900} ]; then got=$k; echo "STORY-SLOT $got taken: load $l stayed at or above $ml for ${STORY_SLOT_LOAD_WAIT:-900}s, proceeding"; return 0; fi
        [ $(((SECONDS-b) % 60)) -lt $P ] && echo "STORY-SLOT: free but load $l >= $ml, waiting $(date +%T)"
      fi
      exec 8>&-
    done
    [ $w -ge $((3600/P)) ] && { echo "STORY-SLOT: both held for 60 min"; exit 84; }
    [ $((w % (60/P))) = 0 ] && echo "STORY-SLOT: both held, waiting $(date +%T)"
    w=$((w+1)); command sleep $P
  done
}; got=
s_GOFMT(){ local l; l=$(gofmt -l apps/engine catalog specs); echo "GOFMT[$(echo $l)]"; [ -z "$l" ]; }
s_VET(){ local a b; TIMEFORMAT='VET-CPU user %U sys %S real %R'
  time { (cd apps/engine && go vet ./... && go vet -tags world ./... && echo VET-OK); a=$?
  (cd specs && go vet ./... && echo SPECSVET-OK); b=$?; }
  [ $a = 0 ] && [ $b = 0 ]; a=$?; echo VET=$a; return $a
}
s_LINT(){ local rc; GOOS=linux $(go tool -n golangci-lint) run --allow-parallel-runners ./apps/engine/... ./catalog/... ./specs/... > $R/$L-lint$n.log 2>&1; rc=$?; echo LINT=$rc; grep -E "\.go:[0-9]+|issues" $R/$L-lint$n.log | head -20; return $rc; }
s_GEN(){ local rc; mkdir -p .artifacts/go
  STATION_BENCH=${STATION_BENCH:-$HOME/bench} nl make generate >$R/$L-gen$n.log 2>&1; rc=$?; echo GEN=$rc; echo "DRIFT[$(git status --porcelain | tr '\n' ' ')]"
  drift=0; [ -n "$(git status --porcelain)" ] && drift=1 && git diff > $R/$L-drift$n.patch && echo "drift diff kept: $R/$L-drift$n.patch"
  return $rc
}
s_ARCH(){ (cd apps/engine && nl timeout 40m go test -p 4 -count=1 -timeout 20m ../../specs/architecture/ > $R/$L-arch$n.log 2>&1; rc=$?; echo ARCH=$rc; grep -E "^(--- FAIL|FAIL|panic)" $R/$L-arch$n.log | head -20; exit $rc); }
s_GOTEST(){ (cd apps/engine && nl timeout 40m go test -p 4 -count=1 -timeout 20m ./... > $R/$L-gotest$n.log 2>&1; rc=$?; echo GOTEST=$rc; grep -E "^(--- FAIL|FAIL|panic)" $R/$L-gotest$n.log | head -20; exit $rc); }
s_RACE(){ local rc; nl timeout 40m make race > $R/$L-race$n.log 2>&1; rc=$?; echo RACE=$rc; grep -E "^(--- FAIL|FAIL|panic|WARNING: DATA RACE)" $R/$L-race$n.log | head -20; return $rc; }
s_MAKELINT(){ local rc; nl make lint >$R/$L-makelint$n.log 2>&1; rc=$?; echo MAKELINT=$rc; sed 's/\x1b\[[0-9;]*m//g' $R/$L-makelint$n.log | grep -vE '^\s*$' | tail -25; return $rc; }
s_ROOTLINT(){ local rc; (cd "$WT" && nl pnpm install --frozen-lockfile >$R/$L-rootinstall$n.log 2>&1 && nl make lint >$R/$L-rootlint$n.log 2>&1); rc=$?; echo ROOTLINT=$rc; sed 's/\x1b\[[0-9;]*m//g' $R/$L-rootlint$n.log 2>/dev/null | grep -vE '^\s*$' | tail -25; return $rc; }
s_BUILD(){ local rc; mkdir -p .artifacts/go
  go build -tags world -ldflags "-X github.com/jterrazz/studio-station/apps/engine/wire.version=$(git describe --tags --always --dirty --long)" -o .artifacts/go/station-test ./apps/engine/cmd/station && touch .artifacts/go/station-test; rc=$?; echo BUILD=$rc; return $rc
}
s_STORIES(){ local k rc; k=${STORIES_WORKERS:-$(l=$(awk '{print int($1)}' /proc/loadavg); f=$(($(nproc)-l)); [ $f -gt 8 ] && f=8; [ $f -lt 2 ] && f=2; echo $f)}; echo "STORIES-WORKERS $k"
  nl $NS env ${UPD:+TEST_UPDATE=1} STATION_SPEC_BUILT=1 ${TMPDIR:+TMPDIR=$TMPDIR} timeout 60m npm --workspace specs exec -- vitest --run --maxWorkers=$k "${FILTERS[@]:-cli}" > $R/$L-stories$n.log 2>&1; rc=$?; echo STORIES=$rc; exec 8>&-
  sed 's/\x1b\[[0-9;]*m//g' $R/$L-stories$n.log | grep -E "^ +(×|❯) |Test Files|Tests |FAIL|Error" | cut -c1-220 | head -40; return $rc
}
mkdir -p "$W"; df -h ~ "$W" /tmp | tail -n +2
[ -n "$CHEAP" ] && take_cheap
# invariant: the per-label node clone is built once, under a lock: runs of one label in parallel wait for it instead of racing on it.
exec 6>$R/$L-node.lock; flock 6
if [ ! -d $W/$L-node/machines/node_modules ]; then
  t=$(now)
  rm -rf "${W:?}/$L-node"; git clone -q -b $B $R/$L-cc.bundle $W/$L-node && cd $W/$L-node && git reset -q --hard $sha && cd machines && npm ci >$R/$L-npmci.log 2>&1; rc=$?; echo NPMCI=$rc
  (cd $W/$L-node/machines && cd "$(ls -d apps/desktop apps/window 2>/dev/null | head -1)" && npx playwright install chromium-headless-shell >/dev/null 2>&1)
  cd ~; row NPMCI $rc $(($(now)-t))
fi
flock -u 6
# invariant: a lane clones to a fixed path so Go's build cache, keyed by the directory, hits on the next commit: <label>-cc-wt, or under CHEAP cc-wt-s<slot>, shared by every label since a cheap slot has one holder on the VM; two loops of a label never meet, cc-loop.sh refuses the second.
# invariant: the lane's node_modules is hard-linked from the label's node clone, so both sit in CC_WORK, on one filesystem.
if [ -n "$CK" ]; then WT=$W/cc-wt-s$CK; else WT=$W/$L-cc-wt; fi; rm -rf "${WT:?}"
lane(){ git clone -q -b $B $R/$L-cc.bundle "$WT" && cd "$WT" && git reset -q --hard $sha && git log -1 --oneline && cd machines && cp -al $W/$L-node/machines/node_modules .; }
timed CLONE lane || exit 9
# invariant: no step here draws the menu bar: a commit that moves a file under machines/apps/menubar/, since the launch's base (CC_BASE) or else since its first parent, says so on one MAC-OWED line, and cc-verdict.py carries it into the verdict as the run owed, tip-mac.sh.
echo "MAC-OWED[$(git -C "$WT" diff --name-only "${CC_BASE:-$sha^}" "$sha" -- machines/apps/menubar 2>/dev/null | head -3 | tr '\n' ' ' | sed 's/ $//')]"
[ -n "$SEL" ] && echo "ONLY[${SEL// /,}]"
red=; left=
for s in $STEPS; do
  run "$s" || continue
  early=; case " $EARLY " in *" $s "*) early=1 ;; esac
  if [ -z "$early" ] && [ -z "$CHEAP" ] && [ -n "$red" ]; then left=$left,$s; echo "STEP $s skip -"; continue; fi
  case " $SLOTTED " in *" $s "*) [ -n "$got" ] || timed SLOT-WAIT take_slot ;; esac
  timed "$s" "s_$s" || { [ -n "$early" ] && red=$red,$s; }
  [ "$s" = GEN ] && row DRIFT "$drift" 0
done
[ -n "$left" ] && echo "NOT-RUN[${left#,}] after a red early step: ${red#,}"
echo CC-DONE $sha
exit 0
