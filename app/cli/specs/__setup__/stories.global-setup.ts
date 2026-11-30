import { execFileSync } from 'node:child_process';
import { renameSync } from 'node:fs';

import { BINARY, LOST, MEMBER, NO_TART, OPENED } from './built.js';
import { placed } from './placed.js';
import { standIn } from './stand-in.js';

// invariant: an engine that stops answering in the middle of a call: it holds the socket, takes each connection, and
// closes it on the first line it reads, before any answer.
const LOST_ENGINE = `import { createServer } from 'node:net';
import { writeFileSync } from 'node:fs';
const [socket, ready] = process.argv.slice(2);
createServer((connection) => connection.once('data', () => connection.destroy())).listen(socket, () => writeFileSync(ready, 'ready'));
`;

// invariant: the program is built once a run, before any story runs, and never by a worker: two story files never
// build it at once. It is built under a name of its own and renamed onto its place, as the stand-in and the lost
// engine are placed, so two runs side by side each hand their stories a whole program. It reads its `tart` at a
// place of its folder of artifacts where nothing is installed, never where Homebrew installs it, so no story runs the
// `tart` of the computer it runs on, and none finds one on its PATH.
export default function setup(): void {
    const tart = `-X spwn.sh/core/machine/hypervisor/internal/infrastructure/tart.installed=${NO_TART}`;
    execFileSync('go', ['build', `-ldflags=${tart}`, '-o', `${BINARY}.${process.pid}`, '.'], {
        cwd: MEMBER,
        stdio: 'inherit',
    });
    renameSync(`${BINARY}.${process.pid}`, BINARY);
    placed(LOST, LOST_ENGINE);
    placed(OPENED, standIn(BINARY, process.execPath, LOST), 0o755);
}
