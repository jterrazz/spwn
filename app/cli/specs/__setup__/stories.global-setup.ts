import { execFileSync } from 'node:child_process';
import { existsSync, renameSync } from 'node:fs';

import { BINARY, LOST, OPENED, ORACLE, ROOT, TYPESCRIPT } from './built.js';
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
// engine are placed, so two runs side by side each hand their stories a whole program. It is told this computer is
// no Mac, whatever system the stories run on, so what it lists is the same on Linux and on macOS, and that the `ssh`
// a login runs is the one a ground lays at `.local/bin/ssh` in the run's home, so a story never runs the system's.
// invariant: while `make port-stories` holds its marker the program is the TypeScript one, built from
// `app/cli/spwn.bin.ts` at the root of the repository, whatever the stories then say of it; the stories themselves are
// the same files, unchanged.
export default function setup(): void {
    if (existsSync(TYPESCRIPT)) {
        execFileSync(
            'bun',
            ['build', '--compile', `--outfile=${BINARY}.${process.pid}`, 'app/cli/spwn.bin.ts'],
            { cwd: ROOT, stdio: 'inherit' },
        );
    } else {
        execFileSync('make', ['-s', 'oracle-shared'], { cwd: ROOT, stdio: 'inherit' });
        execFileSync(
            'env',
            [
                'GOWORK=off',
                'go',
                'build',
                '-ldflags=-X spwn.sh/app.computer=no-mac -X spwn.sh/app.ssh=home',
                '-o',
                `${BINARY}.${process.pid}`,
                '.',
            ],
            {
                cwd: ORACLE,
                stdio: 'inherit',
            },
        );
    }
    renameSync(`${BINARY}.${process.pid}`, BINARY);
    placed(LOST, LOST_ENGINE);
    placed(OPENED, standIn(BINARY, process.execPath, LOST), 0o755);
}
