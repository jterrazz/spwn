// invariant: the opening of every run: the run reaches the home the runner hands through a short link under `/tmp`,
// made for the run and removed after it, since a socket under the run's folder would pass the 104 bytes a socket path
// may hold on macOS; what the run writes in its home still lands in the runner's, and what the command prints names
// the runner's home, never the link, so a story reads its own home exactly. A short home it did not make, one
// `mktemp` failed or answered outside `/tmp/s.`, or one that is no folder of its own, refuses the run before anything
// is removed.
function homed(program: string, node: string): string {
    return `#!/bin/sh
program='${program}'
runner="$HOME"
named='process.stdout.write(require("fs").readFileSync(0, "utf8").replaceAll(process.argv[1], process.argv[2]))'
told() {
    "$program" "$@" > "$short/stdout" 2> "$short/stderr"
    said=$?
    '${node}' -e "$named" "$HOME" "$runner" < "$short/stdout"
    '${node}' -e "$named" "$HOME" "$runner" < "$short/stderr" >&2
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
`;
}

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
    return homed(program, node) + lost(node, engine) + OPENED;
}
