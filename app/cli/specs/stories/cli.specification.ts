import { specification } from '@jterrazz/test';
import { execFileSync } from 'node:child_process';
import { renameSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll } from 'vitest';

const MEMBER = resolve(import.meta.dirname, '../..');
const BINARY = resolve(MEMBER, '.artifacts/go/spwn');
const OPENED = resolve(MEMBER, '.artifacts/go/spwn-opened');
const LOST = resolve(MEMBER, '.artifacts/go/spwn-lost.mjs');

// invariant: every file of stories builds the program as it loads, beside files whose runs already use it, so the
// build lands under a name of its own and replaces the program in one rename: a run never starts a file still written.
const BUILT = `${BINARY}.${process.pid}`;
execFileSync('go', ['build', '-o', BUILT, '.'], { cwd: MEMBER, stdio: 'inherit' });
renameSync(BUILT, BINARY);

// invariant: an engine that stops answering in the middle of a call: it holds the socket, takes each connection, and
// closes it on the first line it reads, before any answer.
const LOST_ENGINE = `import { createServer } from 'node:net';
import { writeFileSync } from 'node:fs';
const [socket, ready] = process.argv.slice(2);
createServer((connection) => connection.once('data', () => connection.destroy())).listen(socket, () => writeFileSync(ready, 'ready'));
`;

// invariant: the stand-in of Spwn Next a story runs through. In a ground that holds `spwn-next-open` it opens the
// engine in the run's own home, holds its stdin, runs the command once the engine answers, then closes that stdin
// and waits for the engine to end. In a ground that holds `spwn-next-lost` the socket at the engine's place is held
// by an engine that stops answering once a call is asked. In any other ground the command runs with Spwn Next closed.
// The run reaches the home the runner hands through a short link under `/tmp`, made for the run and removed after it:
// a socket under the run's folder would pass the 104 bytes a socket path may hold on macOS. What the run writes in its
// home still lands in the runner's. A ground that holds `bin/` puts its programs first on the run's PATH, and one that
// holds `desktop/open` holds the program `open` asks to start Spwn Next.
const STAND_IN = `#!/bin/sh
program='${BINARY}'
if [ -d bin ]; then
    PATH="$(pwd -P)/bin:$PATH"
    export PATH
fi
[ -e "$HOME" ] || mkdir -p "$HOME"
short="$(cd "$(mktemp -d /tmp/s.XXXXXX)" && pwd -P)"
ln -s "$HOME" "$short/h"
HOME="$short/h"
export HOME
trap 'rm -rf "$short"' EXIT
if [ -e spwn-next-lost ]; then
    place="$HOME/.local/state/spwn-next"
    mkdir -p "$place"
    chmod 700 "$place"
    '${process.execPath}' '${LOST}' "$place/engine.sock" "$place/ready" &
    lost=$!
    tries=0
    until [ -e "$place/ready" ]; do
        tries=$((tries + 1))
        [ "$tries" -gt 200 ] && break
        sleep 0.05
    done
    "$program" "$@"
    said=$?
    kill "$lost"
    { wait "$lost"; } 2> /dev/null
    rm -f "$place/engine.sock" "$place/ready"
    exit "$said"
fi
if [ ! -e spwn-next-open ]; then
    "$program" "$@"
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
"$program" "$@"
said=$?
exec 3>&-
wait "$engine"
rm -rf "$held"
exit "$said"
`;

writeFileSync(LOST, LOST_ENGINE);
writeFileSync(OPENED, STAND_IN, { mode: 0o755 });

export const { cleanup, cli } = await specification.cli(OPENED, {
    defaults: {
        GNUPGHOME: null,
        HOME: '$WORKDIR/.home',
        SPWN_CLI_DESKTOP: '$WORKDIR/desktop/open',
        SPWN_ENGINE_HYPERVISOR: '$WORKDIR/hypervisor/tart',
        SPWN_HOME: null,
        SSH_AGENT_PID: null,
        SSH_AUTH_SOCK: null,
        XDG_CACHE_HOME: '$WORKDIR/.home/cache',
        XDG_CONFIG_HOME: '$WORKDIR/.home/config',
        XDG_DATA_HOME: '$WORKDIR/.home/data',
        XDG_STATE_HOME: '$WORKDIR/.home/state',
    },
});

afterAll(cleanup);
