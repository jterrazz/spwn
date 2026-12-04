import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync } from 'node:fs';

import { BINARY, ENGINE, LOST, OPENED, ORACLE, ROOT, TART, TART_SUM, TYPESCRIPT } from './built.js';
import { placed } from './placed.js';
import { internalEngine, standIn } from './stand-in.js';
import type { Opening } from './stand-in.js';

// invariant: an engine that stops answering in the middle of a call: it holds the socket, takes each connection, and
// closes it on the first line it reads, before any answer.
const LOST_ENGINE = `import { createServer } from 'node:net';
import { writeFileSync } from 'node:fs';
const [socket, ready] = process.argv.slice(2);
createServer((connection) => connection.once('data', () => connection.destroy())).listen(socket, () => writeFileSync(ready, 'ready'));
`;

// invariant: the engine's own `tart` of the stories, which keeps its guests as folders under TART_HOME, as the oracle's
// replaced one does: each guest a folder of `vms`, running while it holds the file `running`, which a stop removes. A
// TART_HOME that holds `unanswered` makes every run fail, as a `tart` that does not answer. Anything else it is asked
// is refused by name, so a story never passes on a run the stand-in does not hold.
const OWN_TART = `import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
const home = process.env['TART_HOME'] ?? '';
const args = process.argv.slice(2);
const nl = String.fromCodePoint(10);
const refuse = (said, code) => { process.stderr.write(said + nl); process.exit(code); };
if (home === '') { refuse('tart was told no TART_HOME', 9); }
if (existsSync(join(home, 'unanswered'))) { refuse('tart does not answer', 1); }
const at = (name) => join(home, 'vms', name);
const last = args[args.length - 1] ?? '';
if (args[0] === 'list') {
    const names = existsSync(join(home, 'vms')) ? readdirSync(join(home, 'vms')).toSorted() : [];
    process.stdout.write('[' + names.map((name) => JSON.stringify({ Name: name, Source: 'local', Running: existsSync(join(at(name), 'running')), Disk: 50 })).join(',') + ']' + nl);
} else if (args[0] === 'stop') {
    if (!existsSync(at(last))) { refuse('the virtual machine "' + last + '" does not exist', 1); }
    rmSync(join(at(last), 'running'), { force: true });
} else {
    refuse('the tart of the stories is not asked this: ' + args.join(' '), 64);
}
`;

// invariant: the program is built once a run, before any story runs, and never by a worker: two story files never
// build it at once. It is built under a name of its own and renamed onto its place, as the stand-in and the lost
// engine are placed, so two runs side by side each hand their stories a whole program. It is told this computer is
// no Mac, whatever system the stories run on, so what it lists is the same on Linux and on macOS, and that the `ssh`
// a login runs is the one a ground lays at `.local/bin/ssh` in the run's home, so a story never runs the system's.
// invariant: while `make port-stories` holds its marker the program is the TypeScript one, built from
// `app/cli/spwn.bin.ts` at the root of the repository, whatever the stories then say of it, and the engine a ground
// opens is the port's own program, built from `app/engine/engine.bin.ts` beside it and placed the same way, since the
// command line of the port is no engine. The stand-in hands it a short copy of the runner's home, never a link to it:
// it refuses a folder of its state reached through a link, and the runner's home is too deep for the socket's path to
// hold under its bound. The stories themselves are the same files, unchanged.
export default function setup(): void {
    let opening: Opening = internalEngine;
    if (existsSync(TYPESCRIPT)) {
        for (const [built, entry] of [
            [BINARY, 'app/cli/spwn.bin.ts'],
            [ENGINE, 'app/engine/engine.bin.ts'],
        ] as const) {
            execFileSync(
                'bun',
                ['build', '--compile', `--outfile=${built}.${process.pid}`, entry],
                { cwd: ROOT, stdio: 'inherit' },
            );
        }
        renameSync(`${ENGINE}.${process.pid}`, ENGINE);
        opening = { engine: ENGINE, home: 'copied', opens: `'${ENGINE}'` };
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
    placed(`${TART}.ts`, OWN_TART);
    execFileSync('bun', ['build', '--compile', `--outfile=${TART}.${process.pid}`, `${TART}.ts`], {
        cwd: ROOT,
        stdio: 'inherit',
    });
    placed(
        TART_SUM,
        createHash('sha256')
            .update(readFileSync(`${TART}.${process.pid}`))
            .digest('hex'),
    );
    renameSync(`${TART}.${process.pid}`, TART);
    placed(LOST, LOST_ENGINE);
    placed(
        OPENED,
        standIn({
            engine: LOST,
            node: process.execPath,
            opening,
            program: BINARY,
            tart: { program: TART, sum: TART_SUM },
        }),
        0o755,
    );
}
