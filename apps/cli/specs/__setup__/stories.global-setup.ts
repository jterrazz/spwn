import { guardAt } from '@spwn/test/guard';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, renameSync } from 'node:fs';

import { BINARY, ENGINE, GUARD, LEFT, LOST, OPENED, ROOT, TART, TART_SUM } from './built.js';
import { placed } from './placed.js';
import { standIn } from './stand-in.js';
import { watched } from './stuck.js';
import { swept } from './swept.js';

// invariant: an engine that stops answering in the middle of a call: it holds the socket, takes each connection, and
// closes it on the first line it reads, before any answer.
const LOST_ENGINE = `import { createServer } from 'node:net';
import { writeFileSync } from 'node:fs';
const [socket, ready] = process.argv.slice(2);
createServer((connection) => connection.once('data', () => connection.destroy())).listen(socket, () => writeFileSync(ready, 'ready'));
`;

// invariant: a person who leaves: the command runs in a group of its own, as at a terminal, and is interrupted there once
// the file named stands; its status is the command's.
const LEAVING = `import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
const [sign, program, ...words] = process.argv.slice(2);
const run = spawn(program, words, { detached: true, stdio: 'inherit' });
const waiting = setInterval(() => {
    if (existsSync(sign)) { clearInterval(waiting); process.kill(-run.pid, 'SIGINT'); }
}, 20);
run.once('exit', (code) => { clearInterval(waiting); process.exitCode = code ?? 1; });
`;

// invariant: match the complete inGuest prefix once. Both shell programs are data, including a nested door.
const wrapper = [
    '/bin/sh',
    '-c',
    'PATH="$HOME/.local/bin:$HOME/.bun/bin:/opt/homebrew/bin:/home/linuxbrew/.linuxbrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/local/sbin:/usr/sbin:/sbin:/snap/bin"; export PATH; command -v "$0" >/dev/null 2>&1 || exit 127; exec "$0" "$@"',
];

// invariant: the engine's own `tart` of the stories, which keeps its guests as folders under TART_HOME: each guest a folder of `vms`, running while it holds the file `running`, which a stop removes, the folder itself removed by a delete. A
// TART_HOME that holds `unanswered` makes every run fail, as a `tart` that does not answer. One that holds `unleased`
// boots a guest until it is stopped, and leases it no address. One that holds `fetching` clones until it is ended, and
// writes `fetched` once it began. Anything else it is asked
// is refused by name, so a story never passes on a run the stand-in does not hold.
// invariant: only a guest with replies.json answers exec. Match arguments as data, identifying a door script by
// invariant: a full line and all its arguments. The guest runs no command, even when its answer changes its state.
// invariant: a running guest with no answer of its own to the read of its home answers that nothing Spwn places is there.
export const OWN_TART = `import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
} else if (args[0] === 'exec' && args[1] === 'dev' && existsSync(join(at('dev'), 'running')) && (existsSync(join(home, 'replies.json')) || args.some((word) => word.includes('==spwn-home==')))) {
    const replies = existsSync(join(home, 'replies.json')) ? JSON.parse(readFileSync(join(home, 'replies.json'), 'utf8')) : [];
    const marker = join(at('dev'), 'state');
    const state = existsSync(marker) ? readFileSync(marker, 'utf8') : '';
    const wrapper = ${JSON.stringify(wrapper)};
    const request = args.slice(2);
    const words = wrapper.every((word, i) => request[i] === word) ? request.slice(wrapper.length) : request;
    const door = words[0] === '/bin/sh' && words[1] === '-c' && [undefined, 'sh', 'spwn-door'].includes(words[3]);
    const reply = replies.find(({ argv, after, until }) =>
        (!after || after === state) && until !== state && argv.length === words.length &&
        argv.every((word, i) => door && i === 2 ? words[i].split(nl).includes(word) : word === words[i]));
    if (!reply && door && words[2].includes('==spwn-home==')) {
        process.stdout.write(words.slice(4).filter((path) => !path.includes('*')).map((path) => nl + '==spwn-home== ' + path + ' none' + nl).join(''));
        process.exit(0);
    }
    if (!reply) { refuse('the guest has no answer for ' + words.join(' '), 64); }
    if (reply.becomes) { writeFileSync(marker, reply.becomes); }
    if (reply.output) { process.stdout.write(reply.output); }
    process.exitCode = reply.exit;
} else if (args[0] === 'stop') {
    if (!existsSync(at(last))) { refuse('the virtual machine "' + last + '" does not exist', 1); }
    rmSync(join(at(last), 'running'), { force: true });
} else if (args[0] === 'delete') {
    if (!existsSync(at(last))) { refuse('the virtual machine "' + last + '" does not exist', 1); }
    rmSync(at(last), { recursive: true });
} else if (args[0] === 'run' && existsSync(join(home, 'unleased'))) {
    const marker = join(at(last), 'running');
    writeFileSync(marker, '');
    while (existsSync(marker)) { await new Promise((next) => { setTimeout(next, 20); }); }
} else if (args[0] === 'clone' && existsSync(join(home, 'fetching'))) {
    writeFileSync(join(home, 'fetched'), last);
    setInterval(() => {}, 1000);
} else if (args[0] === 'ip' && existsSync(join(home, 'unleased'))) {
    refuse('no IP address found', 1);
} else {
    refuse('the tart of the stories is not asked this: ' + args.join(' '), 64);
}
`;

// invariant: the program is built once a run, before any story runs, and never by a worker: two story files never
// build it at once. It is built from `apps/cli/spwn.bin.ts` at the root of the repository, and the
// engine a ground opens is built from `apps/engine/engine.bin.ts` beside it, each under a name
// of its own and renamed onto its place, as the stand-in and the lost engine are placed, so two runs side by side each
// hand their stories a whole program. The stand-in hands the engine a short copy of the runner's home, never a link to
// it: it refuses a folder of its state reached through a link, and the runner's home is too deep for the socket's path
// to hold under its bound.
export default function setup(): () => void {
    swept();
    for (const [built, entry] of [
        [BINARY, 'apps/cli/spwn.bin.ts'],
        [ENGINE, 'apps/engine/engine.bin.ts'],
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
    placed(LEFT, LEAVING);
    placed(LOST, LOST_ENGINE);
    placed(
        OPENED,
        standIn({
            engine: LOST,
            guard: guardAt(GUARD),
            left: LEFT,
            node: process.execPath,
            opens: ENGINE,
            program: BINARY,
            tart: { program: TART, sum: TART_SUM },
        }),
        0o755,
    );
    const unwatched = watched({
        program: OPENED,
        say: (text) => {
            process.stderr.write(text);
        },
    });
    return () => {
        unwatched();
        swept();
    };
}
