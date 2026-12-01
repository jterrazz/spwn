// invariant: the opening of every run: the run reaches the home the runner hands through a short link under `/tmp`,
// made for the run and removed after it, since a socket under the run's folder would pass the 104 bytes a socket path
// may hold on macOS; what the run writes in its home still lands in the runner's, and what the command prints names
// the runner's home, never the link, so a story reads its own home exactly, each whole line passed on as it is
// printed, so a command that keeps answering is read before it is stopped. A short home it did not make, one
// `mktemp` failed or answered outside `/tmp/s.`, or one that is no folder of its own, refuses the run before anything
// is removed. The command runs as a terminal runs it, installed: a link `spwn-next` to the program is last on its PATH,
// unless the ground holds `spwn-next-uninstalled`. A ground's `bin/` is first on the PATH of the command and of the
// engine alike, as the defaults of the stories say; one that holds `called/` puts its programs first on the PATH of
// the command alone, never on the engine's, and one that holds `desktop/open` holds the program `open` asks to start
// Spwn Next.
function homed(program: string, node: string): string {
    return `#!/bin/sh
program='${program}'
called="$PATH"
if [ -d called ]; then
    called="$(pwd -P)/called:$called"
fi
runner="$HOME"
named='let kept = ""; const [, from, to] = process.argv; process.stdin.setEncoding("utf8"); process.stdin.on("data", (chunk) => { kept += chunk; const whole = kept.lastIndexOf("\\n") + 1; process.stdout.write(kept.slice(0, whole).replaceAll(from, to)); kept = kept.slice(whole); }); process.stdin.on("end", () => process.stdout.write(kept.replaceAll(from, to)))'
told() {
    mkfifo "$short/stdout" "$short/stderr"
    '${node}' -e "$named" "$HOME" "$runner" < "$short/stdout" &
    out=$!
    '${node}' -e "$named" "$HOME" "$runner" < "$short/stderr" >&2 &
    err=$!
    PATH="$called" "$program" "$@" > "$short/stdout" 2> "$short/stderr"
    said=$?
    wait "$out" "$err"
    return "$said"
}
refused() {
    echo "the stand-in made no short home of its own: $1" >&2
    exit 125
}
[ -e "$HOME" ] || mkdir -p "$HOME"
name='[A-Za-z0-9][A-Za-z0-9][A-Za-z0-9][A-Za-z0-9][A-Za-z0-9][A-Za-z0-9]'
made="$(mktemp -d /tmp/s.XXXXXX)" || refused "mktemp failed"
case "$made" in
    /tmp/s.$name) ;;
    *) refused "mktemp answered '$made'" ;;
esac
[ -d "$made" ] && [ ! -L "$made" ] && [ -O "$made" ] || refused "'$made' is no folder of its own"
short="$(cd "$made" && pwd -P)" || refused "'$made' does not resolve"
case "$short" in
    /tmp/s.$name | /private/tmp/s.$name) ;;
    *) refused "'$made' resolves to '$short'" ;;
esac
ln -s "$HOME" "$short/h"
HOME="$short/h"
export HOME
trap 'rm -rf "$short"' EXIT
if [ ! -e spwn-next-uninstalled ]; then
    mkdir "$short/b"
    ln -s "$program" "$short/b/spwn-next"
    called="$called:$short/b"
fi
`;
}

// invariant: in a ground that holds `spwn-next-log` that file is laid as the engine's log in its folder of state, each
// folder at 0700 and the file at 0600, once, before the first run of the story; a log already laid is left as it is.
const LOGGED = `if [ -e spwn-next-log ] && [ ! -e "$HOME/.local/state/spwn-next/logs/engine.log" ]; then
    mkdir -p "$HOME/.local/state/spwn-next/logs"
    chmod 700 "$HOME/.local/state/spwn-next" "$HOME/.local/state/spwn-next/logs"
    cp spwn-next-log "$HOME/.local/state/spwn-next/logs/engine.log"
    chmod 600 "$HOME/.local/state/spwn-next/logs/engine.log"
fi
`;

// invariant: in a ground that holds `home/`, each file under it is laid at the same path in the run's home, once, before
// invariant: the first run of the story, every folder it makes and the file closed to writes by others: the released
// invariant: Spwn's command line among them, which the engine runs from its place in the home alone, never the PATH,
// invariant: and the `ssh` the stories' build logs in by, beside it.
const HOMED = `if [ -d home ]; then
    (cd home && find . -type f) | while IFS= read -r laid; do
        [ -e "$HOME/$laid" ] && continue
        mkdir -p "$HOME/$(dirname "$laid")"
        chmod go-w "$HOME/$(dirname "$laid")"
        cp -p "home/$laid" "$HOME/$laid"
        chmod go-w "$HOME/$laid"
    done
fi
`;

// invariant: in a ground that holds `spwn-next-lost` the socket at the engine's place is held by an engine that stops
// answering once a call is asked.
function lost(node: string, engine: string): string {
    return `if [ -e spwn-next-lost ]; then
    place="$HOME/.local/state/spwn-next"
    mkdir -p "$place"
    chmod 700 "$place"
    '${node}' '${engine}' "$place/engine.sock" "$place/ready" &
    lost=$!
    tries=0
    until [ -e "$place/ready" ]; do
        tries=$((tries + 1))
        [ "$tries" -gt 200 ] && break
        sleep 0.05
    done
    told "$@"
    said=$?
    kill "$lost"
    { wait "$lost"; } 2> /dev/null
    rm -f "$place/engine.sock" "$place/ready"
    exit "$said"
fi
`;
}

// invariant: in a ground that holds `released-socket`, a listener stands at the path that file names below the run's
// home for the command alone, as the released Spwn's engine answers there; the ground names the place, since only an
// adapter `replaced` may.
function released(node: string, engine: string): string {
    return `if [ -e released-socket ]; then
    socket="$HOME/$(cat released-socket)"
    mkdir -p "$(dirname "$socket")"
    '${node}' '${engine}' "$socket" "$socket.ready" &
    answering=$!
    tries=0
    until [ -e "$socket.ready" ]; do
        tries=$((tries + 1))
        [ "$tries" -gt 200 ] && break
        sleep 0.05
    done
    told "$@"
    said=$?
    kill "$answering"
    { wait "$answering"; } 2> /dev/null
    rm -f "$socket" "$socket.ready"
    exit "$said"
fi
`;
}

// invariant: in a ground that holds `spwn-next-open` the stand-in opens the engine in the run's own home, holds its
// stdin, runs the command once the engine answers, then closes that stdin and waits for the engine to end. In any
// other ground the command runs with Spwn Next closed.
const OPENED = `if [ ! -e spwn-next-open ]; then
    told "$@"
    exit $?
fi
held="$(mktemp -d "$HOME/.held.XXXXXX")"
mkfifo "$held/stdin"
"$program" internal engine < "$held/stdin" > /dev/null 2>&1 &
engine=$!
exec 3> "$held/stdin"
tries=0
until "$program" status > /dev/null 2>&1; do
    tries=$((tries + 1))
    [ "$tries" -gt 200 ] && break
    sleep 0.05
done
told "$@"
said=$?
exec 3>&-
wait "$engine"
rm -rf "$held"
exit "$said"
`;

// value: the stand-in of Spwn Next a story runs through, for the program, the node and the lost engine it is handed.
export function standIn(program: string, node: string, engine: string): string {
    return (
        homed(program, node) + LOGGED + HOMED + lost(node, engine) + released(node, engine) + OPENED
    );
}
