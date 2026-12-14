import type { Channel } from '@spwn/core/kernel/configuration/channels';
import { placeOf } from '@spwn/core/kernel/configuration/place';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { asked } from '../../../__tests__/__setup__/ground.ts';
import { alive, answers, endedWithin, homed, inTree, opened, pidOf, soon } from './homes.ts';
import type { Place } from './homes.ts';
import { ownPath } from './kept.ts';

// value: the marker the owner makes in the one account whose engine may run machines of its own, laid in a home of the
// proofs.
export function marked(home: string, channel: Channel = 'next'): void {
    const folder = join(home, '.config', placeOf(channel).leaf);
    mkdirSync(folder, { mode: 0o700, recursive: true });
    writeFileSync(join(folder, 'own-machines'), '', { mode: 0o600 });
}

// invariant: the engine's own `tart` of a proof is a program of the system the proof runs on, built by the Bun that
// runs it from the source handed, laid where the engine finds its own copy, closed to others, with the sum its place
// records beside it, so the engine runs it as it runs the one it placed.
export function ownTart(place: Place, source: string): void {
    const work = homed();
    const script = join(work, 'tart.ts');
    const built = join(work, 'tart');
    writeFileSync(script, source);
    const build = inTree(['bun', 'build', '--compile', script, '--outfile', built]);
    if (build.exit !== 0) {
        throw new Error(`the engine's own tart of the proof was not built: ${build.stderr}`);
    }
    const bytes = readFileSync(built);
    const folder = join(place.data, 'tart', 'tart.app', 'Contents', 'MacOS');
    mkdirSync(folder, { mode: 0o700, recursive: true });
    writeFileSync(join(folder, 'tart'), bytes, { mode: 0o700 });
    writeFileSync(
        join(place.data, 'tart', 'tart.sum'),
        new Bun.CryptoHasher('sha256').update(bytes).digest('hex'),
        { mode: 0o600 },
    );
}

// value: a `tart` that keeps its guests as folders under TART_HOME, as the oracle's replaced one does
// (`__legacy__/go/app/specs/replaced/tart/main.go`): a clone copies the configuration, a run holds a pipe named
// `running` in the guest's folder until a stop or a shutdown removes it, or the process that ran it ends, which ends
// the run too, so none outlives the engine that started it; a delete of a running guest is refused, the
// guest's host key and address are fixed, and a program asked inside a running guest is the script of its name in
// `programs` under TART_HOME, when there is one, asked bare or through the guest's own shell as the engine asks it on
// a Mac (`inGuest`), and started in the root of the computer, stricter than `tart exec`, which starts a command in its
// user's home, so a step that relies on where it starts is caught (plan amendments 203 (b) and 204); every run is
// written down, word by word, in the file given.
export function guests(runs: string): string {
    return [
        "import { appendFileSync, closeSync, constants, existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';",
        "import { basename, join } from 'node:path';",
        "const home = process.env['TART_HOME'] ?? '';",
        'const args = process.argv.slice(2);',
        'const nl = String.fromCodePoint(10);',
        `appendFileSync(${JSON.stringify(runs)}, args.join(' ') + nl);`,
        'if (home === "" || args.length === 0) { process.exit(9); }',
        "const at = (name) => join(home, 'vms', name);",
        'const there = (name) => existsSync(at(name));',
        "const running = (name) => existsSync(join(at(name), 'running'));",
        'const refuse = (said) => { process.stderr.write(said + nl); process.exit(1); };',
        "const halt = (name) => { const mark = join(at(name), 'running'); try { closeSync(openSync(mark, constants.O_WRONLY | constants.O_NONBLOCK)); } catch {} rmSync(mark, { force: true }); };",
        'const last = args[args.length - 1] ?? "";',
        'switch (args[0]) {',
        "case 'list': { const names = existsSync(join(home, 'vms')) ? readdirSync(join(home, 'vms')) : []; process.stdout.write('[' + names.map((name) => JSON.stringify({ Name: name, Source: 'local', Running: running(name), Disk: 50 })).join(',') + ']' + nl); break; }",
        "case 'clone': { const [, from = '', to = ''] = args; if (!there(from)) { refuse('VM \"' + from + '\" does not exist'); } if (there(to)) { refuse('VM \"' + to + '\" already exists'); } mkdirSync(at(to), { mode: 0o700, recursive: true }); writeFileSync(join(at(to), 'config.json'), readFileSync(join(at(from), 'config.json')), { mode: 0o600 }); break; }",
        "case 'run': { if (!there(last)) { refuse('VM \"' + last + '\" does not exist'); } const mark = join(at(last), 'running'); const made = Bun.spawnSync(['/usr/bin/mkfifo', '-m', '600', mark]); if (made.exitCode !== 0) { refuse(made.stderr.toString()); } const parent = process.ppid; setInterval(() => { if (!existsSync(mark) || process.ppid !== parent) { rmSync(mark, { force: true }); process.exit(0); } }, 50); break; }",
        "case 'stop': { halt(last); break; }",
        "case 'delete': { const name = args[1] ?? ''; if (running(name)) { refuse('VM \"' + name + '\" is running'); } rmSync(at(name), { force: true, recursive: true }); break; }",
        "case 'exec': { const name = args[1] ?? ''; if (!there(name)) { refuse('VM \"' + name + '\" does not exist'); } if (!running(name)) { refuse('VM \"' + name + '\" is not running'); } const said = args.slice(2).join(' '); if (said.includes('poweroff') || said.includes('shutdown')) { halt(name); } if (said.includes('/etc/ssh/ssh_host_ed25519_key.pub')) { process.stdout.write('ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIG+bdEtsnK57StLhS+r8K/k6g/HkvwCSWkzXgEapIQ4Z root@guest' + nl); break; } const shelled = args[2] === '/bin/sh' && args[3] === '-c' && (args[4] ?? '').startsWith('PATH=\"$HOME/.local/bin'); const asked = shelled ? args.slice(5) : args.slice(2); const script = join(home, 'programs', basename(asked[0] ?? '.')); if (asked.length > 0 && existsSync(script)) { const ran = Bun.spawnSync(['/bin/sh', script, ...asked.slice(1)], { cwd: '/', stdio: ['inherit', 'inherit', 'inherit'] }); process.exit(ran.exitCode ?? 1); } break; }",
        "case 'set': { break; }",
        "case 'ip': { process.stdout.write('192.0.2.1' + nl); break; }",
        'default: { process.exit(9); }',
        '}',
        '',
    ].join('\n');
}

// value: the paths a machine's life may make outside the engine's four folders: the owner's folder of ssh and the
// file the engine writes the machine's login in, and the root of state the engine's own folder lies in.
const sshAndState = new Set(['.ssh', '.ssh/config', '.local/state']);

// value: whether a path a machine's life made is one it may make: under the engine's four folders, or one of those.
export function madeByTheLife(name: string): boolean {
    return ownPath(name) || sshAndState.has(name);
}

// value: the prefix of a run that places the device's key in the guest's admin account, as root.
const placing = 'exec dev sudo -n -- /bin/';

// value: whether a run of `tart` is a step of the life: no list, no placing of the device's key.
export function lived(run: string): boolean {
    return run !== '' && run !== 'list --format json' && !run.startsWith(placing);
}

// value: the runs that place this Mac's device key in a Linux guest's admin account, its line read as one word, which
// a start on a host that holds a device key adds (a Mac), and one without makes none of.
export const keyPlaced =
    process.platform === 'darwin'
        ? [
              `${placing}mkdir -p /home/admin/.ssh`,
              `${placing}sh -c umask 077 && printf '%s\\n' "$1" > /home/admin/.ssh/authorized_keys sh ecdsa-sha2-nistp256 <key>`,
              `${placing}chown -R admin:admin /home/admin/.ssh`,
              `${placing}chmod 700 /home/admin/.ssh`,
          ]
        : [];

// value: whether a run of `tart` places the device's key in the guest's admin account.
export function placesTheKey(run: string): boolean {
    return run.startsWith(placing);
}

// value: a run that places the device key, its key written `<key>`.
export function keyless(run: string): string {
    return run.replace(/ecdsa-sha2-nistp256 [A-Za-z0-9+/=]+$/u, 'ecdsa-sha2-nistp256 <key>');
}

// value: This Mac as `machines.list` answers it first on a Mac, its kind said, its id the word every caller keys it by,
// and on no other system (plan amendments 140 (a), 143 (c) and 157, QA-REAL part 3's R4).
const thisMacListed =
    process.platform === 'darwin'
        ? ['{"id":"This Mac","kind":"this-mac","name":"This Mac","state":"running"}']
        : [];

// value: the answer of `machines.list` that holds the machines given, This Mac first on a Mac.
export function listedHere(...machines: readonly string[]): string {
    return `{"answer":{"machines":[${[...thisMacListed, ...machines].join(',')}]}}`;
}

// value: the line `machines list` prints first for This Mac on a Mac, and nothing on any other system.
export const thisMacRow = process.platform === 'darwin' ? 'This Mac\trunning\n' : '';

// value: what the command line says when Spwn is not open.
export const notOpen = 'Spwn Next is not open. Open it: spwn-next open\n';

// value: a `tart` that writes down every run of it, word by word, in the file given, and answers nothing.
export function recording(runs: string): string {
    return `#!/bin/sh\necho "$*" >> '${runs}'\n`;
}

// invariant: the pid is written in the lock after the socket is bound, so an engine holds its place once both say so.
export async function holding(place: Place, engine: { readonly pid: number }): Promise<boolean> {
    return (await answers(place.socket)) && pidOf(place) === engine.pid;
}

// value: whether the engine of that pid is gone and its socket with it, and a second engine takes its place at once,
// its lock left free; the second is ended by the end of its stdin.
export async function goneAndFree(place: Place, pid: number): Promise<boolean> {
    const gone = await soon(() => !alive(pid) && !existsSync(place.socket));
    const again = opened(place.home);
    const taken = await soon(async () => await answers(place.socket));
    await again.stdin.end();
    return gone && taken && (await endedWithin(again)) === 0;
}

// value: the first line of a call asked of the engine on a connection of its own past the lines of its operation, read
// as the document it answers.
export async function call(place: Place, line: string): Promise<string> {
    const answered = await asked(place.socket, line);
    return answered.split('\n').find((said) => !said.startsWith('{"operation":')) ?? '';
}
