import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, renameSync } from 'node:fs';

import { BINARY, ENGINE, LOST, OPENED, ROOT, TART, TART_SUM } from './built.js';
import { placed } from './placed.js';
import { standIn } from './stand-in.js';

// invariant: an engine that stops answering in the middle of a call: it holds the socket, takes each connection, and
// closes it on the first line it reads, before any answer.
const LOST_ENGINE = `import { createServer } from 'node:net';
import { writeFileSync } from 'node:fs';
const [socket, ready] = process.argv.slice(2);
createServer((connection) => connection.once('data', () => connection.destroy())).listen(socket, () => writeFileSync(ready, 'ready'));
`;

// invariant: the engine's own `tart` of the stories, which keeps its guests as folders under TART_HOME, as the oracle's
// replaced one does: each guest a folder of `vms`, running while it holds the file `running`, which a stop removes, the folder itself removed by a delete. A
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
} else if (args[0] === 'delete') {
    if (!existsSync(at(last))) { refuse('the virtual machine "' + last + '" does not exist', 1); }
    rmSync(at(last), { recursive: true });
} else {
    refuse('the tart of the stories is not asked this: ' + args.join(' '), 64);
}
`;

// invariant: the program is built once a run, before any story runs, and never by a worker: two story files never
// build it at once. It is the TypeScript one, built from `app/cli/spwn.bin.ts` at the root of the repository, and the
// engine a ground opens is the port's own program, built from `app/engine/engine.bin.ts` beside it, each under a name
// of its own and renamed onto its place, as the stand-in and the lost engine are placed, so two runs side by side each
// hand their stories a whole program. The stand-in hands the engine a short copy of the runner's home, never a link to
// it: it refuses a folder of its state reached through a link, and the runner's home is too deep for the socket's path
// to hold under its bound.
export default function setup(): void {
    for (const [built, entry] of [
        [BINARY, 'app/cli/spwn.bin.ts'],
        [ENGINE, 'app/engine/engine.bin.ts'],
    ] as const) {
        execFileSync('bun', ['build', '--compile', `--outfile=${built}.${process.pid}`, entry], {
            cwd: ROOT,
            stdio: 'inherit',
        });
    }
    renameSync(`${ENGINE}.${process.pid}`, ENGINE);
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
            opening: { engine: ENGINE, home: 'copied', opens: `'${ENGINE}'` },
            program: BINARY,
            tart: { program: TART, sum: TART_SUM },
        }),
        0o755,
    );
}
