import { allowing, judged } from './bounded.js';
import { CLONED } from './cloned.js';
import { recorded } from './recorded.js';

// value: how the short home stands for the runner's: a link to it, or a copy of it written back whole when the run
// ends, for an engine that refuses a home reached through a link. A ground that holds `own-tart` is always copied:
// the engine runs its own `tart` only by a path no link stands on.
export type Homing = 'copied' | 'linked';

const LINKED = `ln -s "$HOME" "$short/h"
trap 'rm -rf "$short"' EXIT
`;

// invariant: a copied home is the runner's, its modes, links and times kept, copied in before the run and written back
// over the runner's whole once it ends, however it ends, what the run removed removed there too; the copy is removed
// after, as the link is.
// invariant: a home that is a file is copied as that file, and written back over it the same way.
const COPIED = `if [ -d "$HOME" ]; then
    mkdir "$short/h"
    cp -a "$HOME/." "$short/h/" || refused "the home was not copied"
    trap 'find "$runner" -mindepth 1 -delete; cp -a "$short/h/." "$runner/"; rm -rf "$short"' EXIT
else
    cp -a "$HOME" "$short/h" || refused "the home was not copied"
    trap 'rm -f "$runner"; cp -a "$short/h" "$runner"; rm -rf "$short"' EXIT
fi
`;

// invariant: a run stopped by a signal ends by its own `exit`, since `sh` leaves the EXIT trap that removes the short
// home aside when a signal ends it. `run` names the process, so the suite sweeps the home of a run killed outright.
const SIGNALLED = `echo "$$" > "$short/run"
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM
`;

// invariant: the opening of every run: the run reaches the home the runner hands through a short link under `/tmp`,
// or a short copy of it,
// made for the run and removed after it, since a socket under the run's folder would pass the 104 bytes a socket path
// may hold on macOS; what the run writes in its home still lands in the runner's, and what the command prints names
// the runner's home, never the link, so a story reads its own home exactly, each whole line passed on as it is
// printed, so a command that keeps answering is read before it is stopped. Each stream is read by the path of its
// FIFO, never as node's stdin, whose end node on macOS never sees once the command closes it; while the command and
// its readers run, the shell's own errors alone go nowhere, so the line the `sh` of macOS writes of a process a stop
// killed is never read as the command's, while what a reader itself writes to its stderr still reaches the run's. A short home it did not make, one `mktemp` failed or answered outside
// `/tmp/s.`, or one that is no folder of its own, refuses the run before anything is removed. The command runs as a
// terminal runs it, installed: a link `spwn-next` to the program is last on its PATH, unless the ground holds
// `spwn-next-uninstalled`. A ground's `bin/` is first on the PATH of the command and of the
// engine alike, as the defaults of the stories say; one that holds `called/` puts its programs first on the PATH of
// the command alone, never on the engine's. The runner's home is closed to writes by others, as an owner's home is, whatever the umask of the bench
// that made it, and the run makes what it makes under the mask of a Mac's account, 022, so a folder a ground lays in
// the home is closed to others too: an engine, and a reader with none, refuse a folder of its state under a home
// others may write in.
// invariant: a placed file prints its absolute path. Only the two random roots of the story are named in the
// transcript, with a slash boundary so the paths below them and the choice of root are checked exactly.
function homed(given: Standing): string {
    const { node, opening, program } = given;
    return `#!/bin/sh
program='${program}'
entry='${opening.engine ?? program}'
called="$PATH"
if [ -d called ]; then
    called="$(pwd -P)/called:$called"
fi
runner="$HOME"
named='const cwd = process.cwd(); const parent = require("node:path").dirname(cwd); const show = (line) => line.replaceAll(cwd + "/", "$PROJECT/").replaceAll(parent + "/", "$PARENT/").replaceAll(from, to); let kept = ""; const [, from, to, fifo] = process.argv; const read = require("node:fs").createReadStream(fifo, { encoding: "utf8" }); read.on("data", (chunk) => { kept += chunk; const whole = kept.lastIndexOf("\\n") + 1; process.stdout.write(show(kept.slice(0, whole))); kept = kept.slice(whole); }); read.on("end", () => process.stdout.write(show(kept)))'
told() {
    mkfifo "$short/stdout" "$short/stderr"
    exec 4>&2 2> /dev/null
    '${node}' -e "$named" "$HOME" "$runner" "$short/stdout" 2>&4 4>&- &
    out=$!
    '${node}' -e "$named" "$HOME" "$runner" "$short/stderr" >&4 2>&4 4>&- &
    err=$!
    run="$program"
    if [ "$#" -eq 2 ] && [ "$1" = internal ] && [ "$2" = engine ]; then
        run="$entry"
    fi
    PATH="$called" $bound "$run" "$@" > "$short/stdout" 2> "$short/stderr" 4>&-
    said=$?
    wait "$out" "$err"
    exec 2>&4 4>&-
    return "$said"
}
${judged}refused() {
    echo "the stand-in made no short home of its own: $1" >&2
    exit 125
}
unlaid() {
    echo "the stand-in could not lay its ground: $1" >&2
    exit 125
}
umask 022
[ -e "$HOME" ] || mkdir -p "$HOME"
chmod go-w "$HOME"
${MODED}name='[A-Za-z0-9][A-Za-z0-9][A-Za-z0-9][A-Za-z0-9][A-Za-z0-9][A-Za-z0-9]'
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
${SIGNALLED}${allowing(given)}${opening.home === 'linked' ? `if [ -e own-tart ]; then\n${COPIED}else\n${LINKED}fi\n` : COPIED}HOME="$short/h"
export HOME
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

// invariant: in a ground that holds `spwn-next-modes` each folder it names, a line `<mode> <path in the home>`, is given
// that mode before a run, so a story of a folder's mode reads the same whatever the mask its checkout was made under.
const MODED = `if [ -e spwn-next-modes ]; then
    while read -r mode laid; do
        chmod "$mode" "$HOME/$laid" || unlaid "$laid"
    done < spwn-next-modes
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

// invariant: once, before the first run of the story, the owner's preferences are written from the file `preferred.yaml`
// of the ground, each `{{ground}}` in it the ground's path from the root; and, for the oracle alone, which runs the old
// program's machines unless its configuration asks for its own (plan amendment 121 (d)), the configuration.yaml of a
// ground that holds none from its `oracle.yaml`: the port declares no such key and refuses it.
function configuring(node: string, asksOwn: boolean): string {
    const oracle = `[ -e configuration.yaml ] || [ ! -e oracle.yaml ] || cp oracle.yaml configuration.yaml
`;
    return `if [ -e preferred.yaml ] && [ ! -e "$HOME/.config/spwn-next/preferences.yaml" ]; then
    mkdir -p "$HOME/.config/spwn-next"
    '${node}' -e 'process.stdout.write(require("node:fs").readFileSync("preferred.yaml", "utf8").replaceAll("{{ground}}", process.argv[1]))' "$(pwd -P)" > "$HOME/.config/spwn-next/preferences.yaml"
fi
${asksOwn ? oracle : ''}`;
}

// invariant: in a ground that holds `own-tart` the engine's own machines are laid, once, before the first run of the
// story (plan amendment 121 (d)): the engine's own `tart` of the stories at its place in the folder of data, with the
// sum recorded beside it, every folder at 0700; and each guest the file names, a line `<name> running` or
// `<name> stopped`, or `<name> interrupted` for one whose private boot an engine never finished, a folder of the guests that `tart` keeps, or, for a line `unanswered`, a `tart` that answers no
// run, or, for a line `unleased`, one whose guests boot and lease no address.
function ownTart(tart: string, sum: string): string {
    return `if [ -e own-tart ] && [ ! -e "$HOME/.local/share/spwn-next/tart/tart.sum" ]; then
    data="$HOME/.local/share/spwn-next"
    mkdir -p "$data/tart/tart.app/Contents/MacOS" "$data/vms/vms"
    chmod 700 "$HOME/.local" "$HOME/.local/share" "$data" "$data/tart" "$data/tart/tart.app" "$data/tart/tart.app/Contents" "$data/tart/tart.app/Contents/MacOS" "$data/vms" "$data/vms/vms"
    cp '${tart}' "$data/tart/tart.app/Contents/MacOS/tart"
    chmod 700 "$data/tart/tart.app/Contents/MacOS/tart"
    cp '${sum}' "$data/tart/tart.sum"
    chmod 600 "$data/tart/tart.sum"
    while read -r guest state; do
        case "$guest" in
            '') ;;
            unanswered | unleased) : > "$data/vms/$guest" ;;
            *)
                mkdir -m 700 "$data/vms/vms/$guest"
                [ "$state" = running ] && : > "$data/vms/vms/$guest/running"
                [ "$state" = interrupted ] && (umask 077 && echo boot > "$data/vms/vms/$guest/.spwn-pending")
                ;;
        esac
    done < own-tart
fi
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
    judged "$said"
fi
`;
}

// invariant: in a ground that holds `spwn-next-open` the stand-in opens the engine in the run's own home, by the words
// that start it (the program's hidden `internal engine` for the oracle, the engine's own program for the port), holds
// its stdin, runs the command once the engine answers, then closes that stdin and waits for the engine to end. In any
// other ground the command runs with Spwn Next closed.
const opened = (
    engine: string,
    node: string,
    oracle: boolean,
): string => `if [ ! -e spwn-next-open ]; then
    told "$@"
    judged $?
fi
held="$(mktemp -d "$HOME/.held.XXXXXX")"
mkfifo "$held/stdin"
$bound ${engine} < "$held/stdin" > /dev/null 2>&1 &
engine=$!
exec 3> "$held/stdin"
tries=0
until $bound "$program" status --json 2>/dev/null | '${node}' -e 'try { process.exit(JSON.parse(require("node:fs").readFileSync(0, "utf8")).data.open === true ? 0 : 1); } catch { process.exit(1); }'; do
    tries=$((tries + 1))
    [ "$tries" -gt 200 ] && break
    sleep 0.05
done
${recorded(node, oracle)}told "$@"
said=$?
exec 3>&-
wait "$engine"
rm -rf "$held"
judged "$said"
`;

// value: how the oracle's engine is opened: its one program, asked its hidden entry, over a home linked short.
export const internalEngine: Opening = {
    asksOwn: true,
    home: 'linked',
    opens: '"$program" internal engine',
};

// invariant: a story that runs `internal engine` runs the engine's own entry: the oracle's one program, or the port's
// engine, which the command line of the port is not (plan amendment 121 (b)); the words it is asked stay the same.
// value: the program `internal engine` runs, the words that open the engine, how the short home stands for the
// runner's, and whether the engine runs its own machines only when its configuration asks for them, as the oracle does.
export type Opening = {
    readonly asksOwn?: boolean;
    readonly engine?: string;
    readonly home: Homing;
    readonly opens: string;
};

// value: what the stand-in is made of: the program, the node that reads its streams, the engine that stops answering,
// how the engine is opened, the guard that answers for each program started, none on a Mac, and the engine's own `tart`
// of the stories with its sum, none for a proof of the stand-in.
export type Standing = {
    readonly engine: string;
    readonly guard?: string | undefined;
    readonly node: string;
    readonly opening: Opening;
    readonly program: string;
    readonly tart?: { readonly program: string; readonly sum: string };
};

// value: the stand-in of Spwn Next a story runs through.
export function standIn(given: Standing): string {
    const { engine, node, opening, tart = { program: '', sum: '' } } = given;
    return (
        homed(given) +
        LOGGED +
        HOMED +
        CLONED +
        configuring(node, opening.asksOwn === true) +
        ownTart(tart.program, tart.sum) +
        lost(node, engine) +
        opened(opening.opens, node, opening.asksOwn === true)
    );
}
