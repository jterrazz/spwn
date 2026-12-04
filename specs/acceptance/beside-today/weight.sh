#!/bin/bash
# value: the weight of the whole program, the port beside the frozen Go oracle, on the host that runs it (Linux or
# macOS on arm64, a throwaway guest whose sudo asks nothing, never a Mac a person uses): the size of each program, the
# command line's start cold (the file cache dropped first) and warm, the engine's start until it answers, its memory
# at start, idle, under a load and after it, and its processor time over the load; each engine as it ships, the
# guests' programs embedded (on macOS, those a Linux bench packed into .artifacts/guest-programs, copied to the
# clone), and bare, with none, since the oracle and the port each hold what they embed. Run from a clone whose
# `pnpm install` ran, with the pinned Bun and Go on the PATH: `bash specs/acceptance/beside-today/weight.sh`. IDLE (300)
# and LOAD (30) are seconds, PACE (100) the calls a second of the load; OUT the folder it writes
# (~/beside-today-weight), its summary `summary.txt` there.
# invariant: each engine runs from `/` with an environment of its home, LANG and the system's PATH alone, in a home of
# its own made for the run and removed after, as the app starts it; the oracle is handed the roster of `station` it
# read, the port none, since it refuses a home where `station` stands (plan amendment 71). A process this script
# starts is ended by the trap, however the run ends.
set -u
umask 077
case "$(uname -s)" in
Darwin) [ "$(sysctl -n kern.hv_vmm_present 2>/dev/null)" = 1 ] || { echo "weight.sh runs in a virtual Mac alone" >&2; exit 2; };;
Linux) [ -f /var/tmp/spwn-proof-guest ] || { echo "weight.sh runs in a marked throwaway guest alone" >&2; exit 2; };;
*) echo "weight.sh runs on Linux or macOS" >&2; exit 2;;
esac
sudo -n true 2>/dev/null || { echo "weight.sh needs a sudo that asks nothing, to drop the file cache" >&2; exit 2; }
TREE=$(cd "$(dirname "$0")/../../.." && pwd -P)
IDLE=${IDLE:-300}
LOAD=${LOAD:-30}
PACE=${PACE:-100}
R=${OUT:-$HOME/beside-today-weight}
W=$(cd /tmp && pwd -P)/beside-today-weight-$$
PATHS=/usr/bin:/bin:/usr/sbin:/sbin
SEALED=(--no-compile-autoload-bunfig --no-compile-autoload-dotenv --no-compile-autoload-tsconfig --no-compile-autoload-package-json)
pids=()
trap 'for one in ${pids[@]+"${pids[@]}"}; do kill -9 "$one" 2>/dev/null; done; rm -rf "$W"' EXIT INT TERM
rm -rf "$R"; mkdir -p "$R" "$W"
S=$R/summary.txt
say() { echo "$*" | tee -a "$S"; }
rss() { ps -o rss= -p "$1" | tr -d ' '; }
cpu() { if [ -r "/proc/$1/stat" ]; then awk -v hz="$(getconf CLK_TCK)" '{printf "%dms", ($14 + $15) * 1000 / hz}' "/proc/$1/stat"; else ps -o time= -p "$1" | tr -d ' '; fi; }
drop() { if [ "$(uname -s)" = Darwin ]; then sudo -n purge; else sync && echo 3 | sudo -n tee /proc/sys/vm/drop_caches > /dev/null; fi; }

cat > "$W/timed.ts" << 'EOF'
const [runs = '50', cold = 'warm', ...command] = process.argv.slice(2);
const taken: number[] = [];
let exit = 0;
for (let run = 0; run < Number(runs); run += 1) {
    if (cold === 'cold') {
        Bun.spawnSync(['bash', '-c', process.env.DROP ?? 'true'], { stderr: 'inherit', stdout: 'ignore' });
    }
    const from = performance.now();
    const child = Bun.spawnSync(command, { cwd: '/', env: { HOME: process.env.ENGINE_HOME ?? '/nonexistent', LANG: 'en_US.UTF-8', PATH: '/usr/bin:/bin:/usr/sbin:/sbin' }, stderr: 'ignore', stdout: 'ignore' });
    taken.push(performance.now() - from);
    exit = child.exitCode ?? -1;
}
taken.sort((one, other) => one - other);
const at = (part: number): string => (taken[Math.floor((taken.length - 1) * part)] ?? 0).toFixed(1);
console.log(`runs=${taken.length} exit=${exit} median_ms=${at(0.5)} least_ms=${at(0)} p90_ms=${at(0.9)}`);
EOF
cat > "$W/load.ts" << 'EOF'
import { existsSync } from 'node:fs';
const [at = '', pace = '100', seconds = '30', until = ''] = process.argv.slice(2);
const line = '{"call":"engine.status","input":{}}\n';
let answered = 0;
let failed = 0;
let asked = 0;
async function ask(): Promise<boolean> {
    asked += 1;
    return await new Promise((resolve) => {
        let read = '';
        void Bun.connect({
            socket: {
                close(): void {
                    const good = read.includes('"answer"');
                    if (good) answered += 1; else failed += 1;
                    resolve(good);
                },
                data(socket, part): void {
                    read += part.toString();
                    if (read.includes('\n')) socket.end();
                },
                error(): void {},
                open(socket): void {
                    socket.write(line);
                },
            },
            unix: at,
        }).catch(() => {
            failed += 1;
            resolve(false);
        });
    });
}
if (until !== '') {
    const from = performance.now();
    while (!existsSync(at) || !(await ask())) {
        if (performance.now() - from > Number(until)) {
            console.log('answered=0 waited_ms=never');
            process.exit(1);
        }
        await Bun.sleep(2);
    }
    console.log(`answered=1 waited_ms=${(performance.now() - from).toFixed(1)}`);
    process.exit(0);
}
const pending: Promise<boolean>[] = [];
const every = 1000 / Number(pace);
const from = performance.now();
for (let sent = 0; sent < Number(pace) * Number(seconds); sent += 1) {
    const wait = from + sent * every - performance.now();
    if (wait > 0) await Bun.sleep(wait);
    pending.push(ask());
}
await Promise.all(pending);
console.log(`asked=${asked} answered=${answered} failed=${failed} seconds=${((performance.now() - from) / 1000).toFixed(1)}`);
EOF
export DROP="$(declare -f drop); drop"

say "host: $(uname -sm), $(getconf _NPROCESSORS_ONLN) cpus, load $(uptime | sed 's/.*load average[s]*: //')"
say "versions: $(go version | cut -d' ' -f3), bun $(bun --revision), commit $(git -C "$TREE" log -1 --format=%H)"

say "== build"
built() { local name=$1; shift; local from=$SECONDS; (cd "$TREE" && "$@") > "$R/build-$name.log" 2>&1; say "build $name: exit $? in $((SECONDS - from)) s"; }
host=$( [ "$(uname -s)" = Darwin ] && echo darwin-arm64 || echo linux-arm64 )
built door make -s door
built go-guests make -s guests
built go make -s skeleton-build
cp "$TREE/.artifacts/go/spwn" "$W/go"
built go-bare bash -c "cd __legacy__/go && find app/engine/guests -mindepth 1 ! -name .gitkeep -delete && GOWORK=off go build -o $W/go-bare ./app/cli"
if [ "$host" = linux-arm64 ]; then built ts-guests make -s guest-programs; fi
built ts-runtime bun specs/shipped/__setup__/strike.ts host "$W/runtime"
guests=$(cd "$TREE" && ls .artifacts/guest-programs/*.program.zst .artifacts/guest-programs/*.sha256 2>/dev/null | tr '\n' ' ')
built ts-engine bun build --compile "${SEALED[@]}" --compile-executable-path="$W/runtime" --outfile="$W/engine" app/engine/engine.bin.ts ${guests:+--asset-naming=[name].[ext] $guests}
built ts-engine-bare bun build --compile "${SEALED[@]}" --compile-executable-path="$W/runtime" --outfile="$W/engine-bare" app/engine/engine.bin.ts
built ts-cli bun build --compile "${SEALED[@]}" --compile-executable-path="$W/runtime" --outfile="$W/spwn" app/cli/spwn.bin.ts
built ts-guard bun specs/shipped/__setup__/guard.ts ".artifacts/door/$host.supervise" "$W"
for one in go go-bare engine engine-bare spwn; do [ -f "$W/$one" ] && say "size $one: $(wc -c < "$W/$one" | tr -d ' ') bytes"; done
[ -d "$TREE/.artifacts/guest-programs" ] && say "guest programs packed: $(cd "$TREE/.artifacts/guest-programs" && wc -c *.program.zst 2>/dev/null | tr '\n' ';')"

say "== the command line with no engine, --version"
for one in go spwn; do
  say "cold $one --version (cache dropped, 10 runs): $(bun "$W/timed.ts" 10 cold "$W/$one" --version)"
  say "warm $one --version (50 runs): $(bun "$W/timed.ts" 50 warm "$W/$one" --version)"
done

# value: one engine started as the app starts it, given its name (go or ts), its program and its kind (go or ts):
# its process in STARTED, its home in HOMED, the write end of its stdin held open by this script on descriptor 9, and
# copied to 7 for the go engine and 8 for the ts one by the caller, since bash 3.2 of macOS names no descriptor.
engine() {
  local name=$1 program=$2 kind=$3
  HOMED=$W/home-$name
  rm -rf "$HOMED" "$W/stdin-$name"; mkdir -m 700 -p "$HOMED/.local/bin" "$HOMED/.ssh"
  if [ "$kind" = go ]; then
    printf '#!/bin/sh\nprintf "%%s\\n" %s\n' "'{\"macs\":[{\"name\":\"this\",\"this_mac\":true,\"vms\":[]}]}'" > "$HOMED/.local/bin/station"
    chmod 700 "$HOMED/.local/bin/station"
  fi
  mkfifo "$W/stdin-$name"
  exec 9<>"$W/stdin-$name"
  ( cd / && exec env -i HOME="$HOMED" LANG=en_US.UTF-8 PATH=$PATHS "$program" internal engine < "$W/stdin-$name" > "$R/engine-$name.log" 2>&1 7>&- 8>&- 9>&- ) &
  STARTED=$!
  pids+=("$STARTED")
}
sock() { echo "$1/.local/state/spwn-next/engine.sock"; }

# value: the engine's start until it answers, five starts of each, the file cache dropped before each, given what
# the pair is called and the two programs.
starts() {
  local label=$1 one program
  say "== the engine's start until it answers, $label (5 starts each, the file cache dropped before each)"
  for one in go ts; do
    if [ $one = go ]; then program=$2; else program=$3; fi
    for run in 1 2 3 4 5; do
      drop
      engine "$one-start" "$program" "$one"
      say "start $label $one #$run: $(bun "$W/load.ts" "$(sock "$HOMED")" 1 1 10000) rss $(rss "$STARTED") kB cpu $(cpu "$STARTED")"
      exec 9>&-
      kill -TERM "$STARTED" 2>/dev/null; sleep 1; kill -9 "$STARTED" 2>/dev/null; wait "$STARTED" 2>/dev/null
      rm -rf "$HOMED" "$W/stdin-$one-start"
    done
  done
}

# value: the two engines of a pair side by side: memory at start, after 50 calls of the command line, idle, under the
# load and 30 s after it, with the processor time each took; given what the pair is called and the two programs.
pair() {
  local label=$1 one sock pid before lp most now
  say "== the engines side by side, $label"
  engine go "$2" go; pid_go=$STARTED home_go=$HOMED; exec 7>&9 9>&-
  engine ts "$3" ts; pid_ts=$STARTED home_ts=$HOMED; exec 8>&9 9>&-
  sleep 5
  gs=$(sock "$home_go"); ts=$(sock "$home_ts")
  say "$label: go socket $(ls "$gs" 2>&1); ts socket $(ls "$ts" 2>&1)"
  say "$label rss at start: go $(rss $pid_go) kB, ts $(rss $pid_ts) kB"
  say "$label warm go status (50 runs): $(ENGINE_HOME=$home_go bun "$W/timed.ts" 50 warm "$W/go" status)"
  say "$label warm ts status (50 runs): $(ENGINE_HOME=$home_ts bun "$W/timed.ts" 50 warm "$W/spwn" status)"
  say "$label rss after the status runs: go $(rss $pid_go) kB, ts $(rss $pid_ts) kB"
  sleep "$IDLE"
  say "$label rss idle after $IDLE s: go $(rss $pid_go) kB, ts $(rss $pid_ts) kB; cpu go $(cpu $pid_go) ts $(cpu $pid_ts)"
  for one in go ts; do
    if [ "$one" = go ]; then sock=$gs pid=$pid_go; else sock=$ts pid=$pid_ts; fi
    [ -S "$sock" ] || { say "$label load $one: no socket"; continue; }
    before=$(cpu "$pid")
    bun "$W/load.ts" "$sock" "$PACE" "$LOAD" > "$R/load-$label-$one.log" 2>&1 & lp=$!
    pids+=("$lp")
    most=0; while kill -0 $lp 2>/dev/null; do now=$(rss "$pid"); [ "${now:-0}" -gt "$most" ] && most=$now; sleep 0.5; done
    say "$label load $one, $PACE calls a second for $LOAD s: $(cat "$R/load-$label-$one.log"); rss most $most kB, right after $(rss "$pid") kB; cpu before $before after $(cpu "$pid")"
  done
  sleep 30
  say "$label rss 30 s after the loads: go $(rss $pid_go) kB, ts $(rss $pid_ts) kB"
  exec 7>&- 8>&-
  kill -TERM $pid_go $pid_ts 2>/dev/null; sleep 2; kill -9 $pid_go $pid_ts 2>/dev/null
}

starts shipped "$W/go" "$W/engine"
starts bare "$W/go-bare" "$W/engine-bare"
pair shipped "$W/go" "$W/engine"
pair bare "$W/go-bare" "$W/engine-bare"
say "done"
