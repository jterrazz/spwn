import { specification } from '@jterrazz/test';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll } from 'vitest';

const MEMBER = resolve(import.meta.dirname, '../..');
const BINARY = resolve(MEMBER, '.artifacts/go/spwn');
const OPENED = resolve(MEMBER, '.artifacts/go/spwn-opened');

execFileSync('go', ['build', '-o', BINARY, '.'], { cwd: MEMBER, stdio: 'inherit' });

// invariant: the stand-in of Spwn Next a story runs through. In a ground that holds `spwn-next-open` it opens the
// engine in the run's own home, holds its stdin, runs the command once the engine answers, then closes that stdin
// and waits for the engine to end; in any other ground the command runs with Spwn Next closed.
const STAND_IN = `#!/bin/sh
program='${BINARY}'
[ -e spwn-next-open ] || exec "$program" "$@"
mkdir -p "$HOME"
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

writeFileSync(OPENED, STAND_IN, { mode: 0o755 });

export const { cleanup, cli } = await specification.cli(OPENED, {
    defaults: {
        GNUPGHOME: null,
        HOME: '$WORKDIR/.home',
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
