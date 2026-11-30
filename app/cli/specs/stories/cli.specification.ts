import { specification } from '@jterrazz/test';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { afterAll } from 'vitest';

const MEMBER = resolve(import.meta.dirname, '../..');
const BINARY = resolve(MEMBER, '.artifacts/go/spwn');

execFileSync('go', ['build', '-o', BINARY, '.'], { cwd: MEMBER, stdio: 'inherit' });

export const { cleanup, cli } = await specification.cli(BINARY, {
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
