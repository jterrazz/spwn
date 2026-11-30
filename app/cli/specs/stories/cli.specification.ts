import { specification } from '@jterrazz/test';
import { execFileSync } from 'node:child_process';
import { renameSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll } from 'vitest';

import { placed } from '../__setup__/placed.js';
import { standIn } from '../__setup__/stand-in.js';

const MEMBER = resolve(import.meta.dirname, '../..');
const BINARY = resolve(MEMBER, '.artifacts/go/spwn');
const OPENED = resolve(MEMBER, '.artifacts/go/spwn-opened');
const LOST = resolve(MEMBER, '.artifacts/go/spwn-lost.mjs');

execFileSync('go', ['build', '-o', `${BINARY}.${process.pid}`, '.'], {
    cwd: MEMBER,
    stdio: 'inherit',
});
renameSync(`${BINARY}.${process.pid}`, BINARY);

// invariant: an engine that stops answering in the middle of a call: it holds the socket, takes each connection, and
// closes it on the first line it reads, before any answer.
const LOST_ENGINE = `import { createServer } from 'node:net';
import { writeFileSync } from 'node:fs';
const [socket, ready] = process.argv.slice(2);
createServer((connection) => connection.once('data', () => connection.destroy())).listen(socket, () => writeFileSync(ready, 'ready'));
`;

placed(LOST, LOST_ENGINE);
placed(OPENED, standIn(BINARY, process.execPath, LOST), 0o755);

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
