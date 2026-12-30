import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { asked } from '../../../__tests__/support/ground.ts';
import { alive, answers, endedWithin, homed, inTree, opened, pidOf, soon } from './homes.ts';
import type { Place } from './homes.ts';
import { ownPath } from './kept.ts';

// invariant: the engine verifies the entire native program before every guest command. A small launcher keeps
// the Bun runtime out of that repeated hash while running the same script with the same arguments.
function launcher(script: string): string {
    return [
        '#include <unistd.h>',
        'int main(int argc, char **argv) {',
        '    char *args[argc + 2];',
        `    args[0] = ${JSON.stringify(process.execPath)};`,
        `    args[1] = ${JSON.stringify(script)};`,
        '    for (int i = 1; i <= argc; i++) args[i + 1] = argv[i];',
        '    execv(args[0], args);',
        '    return 127;',
        '}',
        '',
    ].join('\n');
}

// invariant: the real `tart` is one program, which the system lists by its own path and its own words. This one stays
// the parent of its script and ends as it ends, so it is listed so; both are in one group.
function shown(script: string): string {
    return launcher(script)
        .replace('#include <unistd.h>', '#include <sys/wait.h>\n#include <unistd.h>')
        .replace(
            '    execv(',
            [
                '    pid_t child = fork();',
                '    if (child > 0) {',
                '        int ended = 0;',
                '        waitpid(child, &ended, 0);',
                '        return WIFEXITED(ended) ? WEXITSTATUS(ended) : 1;',
                '    }',
                '    execv(',
            ].join('\n'),
        );
}

// value: the engine's own `tart` of a proof, by its path in the engine's folder of data.
export function tartOf(place: Place): string {
    return join(place.data, 'tart', 'tart.app', 'Contents', 'MacOS', 'tart');
}

export function ownTart(
    place: Place,
    source: string,
    listed: 'itself' | 'script' = 'script',
): void {
    const work = homed();
    const script = join(work, 'tart.ts');
    const built = join(work, 'tart');
    writeFileSync(script, source);
    const main = join(work, 'tart.c');
    writeFileSync(main, listed === 'itself' ? shown(script) : launcher(script));
    const build = inTree(['cc', main, '-o', built]);
    if (build.exit !== 0) {
        throw new Error(`the engine's own tart of the proof was not built: ${build.stderr}`);
    }
    const bytes = readFileSync(built);
    const program = tartOf(place);
    mkdirSync(dirname(program), { mode: 0o700, recursive: true });
    writeFileSync(program, bytes, { mode: 0o700 });
    writeFileSync(
        join(place.data, 'tart', 'tart.sum'),
        new Bun.CryptoHasher('sha256').update(bytes).digest('hex'),
        { mode: 0o600 },
    );
}

// value: a `tart` that keeps its guests as folders under TART_HOME: a clone copies the configuration, a run holds a
// pipe named `running` in the guest's folder until a stop or a shutdown removes it, or the process that ran it ends,
// which ends the run too, so none outlives the engine that started it, and a run whose pipe is gone removes none, since
// the one there by then is the next run's; a delete of a running guest is refused, the
// guest's host key and address are fixed, and a program asked inside a running guest is the script of its name in
// `programs` under TART_HOME, when there is one, asked bare or through the guest's own shell as the engine asks it on a
// Mac (`inGuest`), whose line before an input that shell takes, and absent (127) when that folder has none of its name;
// it is started in the root of the computer, stricter than `tart exec`, which starts a command in its user's home, so a
// step that relies on where it starts is caught, and handed its input only under `-i`, as `tart exec` hands it; every
// run is written down, word by word, in the file given.
export function guests(runs: string): string {
    return [
        "import { appendFileSync, closeSync, constants, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';",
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
        "case 'run': { if (!there(last)) { refuse('VM \"' + last + '\" does not exist'); } const mark = join(at(last), 'running'); const made = Bun.spawnSync(['/usr/bin/mkfifo', '-m', '600', mark]); if (made.exitCode !== 0) { refuse(made.stderr.toString()); } const parent = process.ppid; setInterval(() => { const held = existsSync(mark); if (!held || process.ppid !== parent) { if (held) { rmSync(mark, { force: true }); } process.exit(0); } }, 50); break; }",
        "case 'stop': { halt(last); break; }",
        "case 'delete': { const name = args[1] ?? ''; if (running(name)) { refuse('VM \"' + name + '\" is running'); } rmSync(at(name), { force: true, recursive: true }); break; }",
        "case 'exec': { const fed = args[1] === '-i'; if (fed) { args.splice(1, 1); } const name = args[1] ?? ''; if (!there(name)) { refuse('VM \"' + name + '\" does not exist'); } if (!running(name)) { refuse('VM \"' + name + '\" is not running'); } const said = args.slice(2).join(' '); if (said.includes('poweroff') || said.includes('shutdown')) { halt(name); } if (said.includes('/etc/ssh/ssh_host_ed25519_key.pub')) { process.stdout.write('ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIG+bdEtsnK57StLhS+r8K/k6g/HkvwCSWkzXgEapIQ4Z root@guest' + nl); break; } if (said === '/bin/sync') { break; } const shelled = args[2] === '/bin/sh' && args[3] === '-c' && (args[4] ?? '').includes('PATH=\"$HOME/.local/bin'); const asked = shelled ? args.slice(5) : args.slice(2); const script = join(home, 'programs', basename(asked[0] ?? '.')); if (asked.length > 0 && existsSync(script)) { const opens = shelled && (args[4] ?? '').includes('spwn-input') ? 'IFS= read -r opened; ' : ''; const ran = Bun.spawnSync(['/bin/sh', '-c', opens + 'exec /bin/sh \"$0\" \"$@\"', script, ...asked.slice(1)], { cwd: '/', stdio: [fed ? 'inherit' : 'ignore', 'inherit', 'inherit'] }); process.exit(ran.exitCode ?? 1); } if (asked.length > 0 && existsSync(join(home, 'programs')) && !said.includes('shutdown') && !said.includes('poweroff')) { process.stderr.write(asked[0] + ': command not found' + nl); process.exit(127); } break; }",
        "case 'rename': { renameSync(at(args[1] ?? ''), at(last)); break; }",
        "case 'set': { break; }",
        "case 'ip': { process.stdout.write('192.0.2.1' + nl); break; }",
        'default: { process.exit(9); }',
        '}',
        "if (args[0] === 'clone') { writeFileSync(join(at(last), 'disk.img'), '', { mode: 0o600 }); }",
        '',
    ].join('\n');
}

// value: the source of an emulated `tart` with one of its lines changed; a line it does not hold is refused, so a proof
// never runs the plain one believing it changed it.
function changed(source: string, line: string, into: string): string {
    if (!source.includes(line)) {
        throw new Error(`the emulated tart holds no such line: ${line}`);
    }
    return source.replace(line, () => into);
}

// value: the emulated `tart` of a proof, whose clone of a base from the registry makes its guest at once.
export function fetching(runs: string): string {
    return pulling(guests(runs));
}

// value: the source of an emulated `tart` whose clone of a base from the registry makes its guest at once.
export function pulling(source: string): string {
    const to = "at(args[2] ?? '')";
    return changed(
        source,
        "case 'clone': {",
        `case 'clone': { if ((args[1] ?? '').startsWith('ghcr.io/')) { mkdirSync(${to}, { mode: 0o700, recursive: true }); writeFileSync(join(${to}, 'config.json'), (args[1] ?? '').includes('macos') ? '{"os":"darwin"}' : '{"os":"linux"}', { mode: 0o600 }); break; }`,
    );
}

// value: the source of an emulated `tart` whose clone, rename, run, stop or program inside a guest waits, its reach written
// beside, while the folder given holds a file of that guest's name, of its name and `-ip` for the question of its
// address, or `fetch` for a clone from a registry.
export function gated(source: string, folder: string): string {
    const line = 'switch (args[0]) {';
    const named =
        "args[0] === 'clone' ? ((args[1] ?? '').startsWith('ghcr.io/') ? 'fetch' : last) : args[0] === 'exec' ? (args[1] === '-i' ? args[2] : args[1]) : args[0] === 'ip' ? args[1] + '-ip' : last";
    const gate = `if (['clone', 'exec', 'ip', 'rename', 'run', 'stop'].includes(args[0] ?? '')) { const gate = join(${JSON.stringify(folder)}, ${named}); if (existsSync(gate)) { writeFileSync(gate + '.reached', ''); while (existsSync(gate)) { Bun.sleepSync(20); } } }`;
    return changed(source, line, `${gate}\n${line}`);
}

// value: an emulated `tart` whose guests stay up without their engine, until a stop or the end of their home.
export function staying(source: string): string {
    return changed(source, ' || process.ppid !== parent', '');
}

// value: an emulated `tart` whose run, once its pipe is gone, ends only after the next run of its guest made its own.
export function lingering(source: string): string {
    return changed(
        source,
        'setInterval(() => {',
        'setInterval(() => { const existsSync = () => { const held = running(last); while (!running(last) && process.ppid === parent) { Bun.sleepSync(5); } return held; };',
    );
}

// value: an emulated `tart` whose every program asked inside a guest holds until the file `release` exists or the guest
// is stopped: an image build is held at its first step.
export function heldInside(source: string, release: string): string {
    return changed(
        source,
        "case 'exec': {",
        `case 'exec': { while (running(args[1] ?? '') && !existsSync(${JSON.stringify(release)})) { Bun.sleepSync(20); }`,
    );
}

// value: an emulated `tart` whose first program asked inside a guest begins a command there that is no child of it, its
// pid written in the file given, and that ends with its guest alone; the program itself holds until the guest is stopped.
export function working(source: string, pid: string): string {
    const command = `'echo $$ > "$1"; while [ -e "$2" ]; do sleep 0.05; done'`;
    return changed(
        source,
        "case 'exec': {",
        `case 'exec': { if (running(args[1] ?? '')) { const file = ${JSON.stringify(pid)}; if (!existsSync(file)) { Bun.spawn(['/bin/sh', '-c', ${command}, 'guest', file, join(at(args[1] ?? ''), 'running')], { detached: true, stdio: ['ignore', 'ignore', 'ignore'] }).unref(); } while (running(args[1] ?? '')) { Bun.sleepSync(20); } }`,
    );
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

// value: the runs an emulated `tart` wrote down, each whole: a line that begins with no verb goes on with the one before.
export function runsOf(written: string): readonly string[] {
    return written.trimEnd().split(/\n(?=(?:clone|delete|exec|ip|list|rename|run|set|stop) )/u);
}

// value: the run that tries the public password of a base in a Linux guest once the device's key is there, which a
// start on a host that holds a device key adds (a Mac), and one without makes none of. A guest that refuses it is
// asked nothing more.
export const passwordTried =
    process.platform === 'darwin'
        ? [
              `${placing}sh -c printf 'admin\\000' | /usr/sbin/unix_chkpwd admin nullok > /dev/null 2>&1\ncase $? in 7) exit 0 ;; 0) exit 3 ;; *) exit 2 ;; esac`,
          ]
        : [];

// value: whether a run of `tart` is a step of the life: no list, no placing of the device's key.
export function lived(run: string): boolean {
    return run !== 'list --format json' && !placesTheKey(run);
}

// value: the runs that place this Mac's device key in a Linux guest's admin account, its line read as one word, which
// a start on a host that holds a device key adds (a Mac), and one without makes none of.
export const keyPlaced =
    process.platform === 'darwin'
        ? [
              `${placing}mkdir -p /home/admin/.ssh`,
              `${placing}sh -c [ "$(/bin/cat /home/admin/.ssh/authorized_keys 2>/dev/null)" = "$1" ] || { umask 077 && printf '%s\\n' "$1" > /home/admin/.ssh/authorized_keys; } sh ecdsa-sha2-nistp256 <key>`,
              `${placing}chown -R admin:admin /home/admin/.ssh`,
              `${placing}chmod 700 /home/admin/.ssh`,
          ]
        : [];

// value: whether a run of `tart` places the device's key in the guest's admin account.
export function placesTheKey(run: string): boolean {
    return run.startsWith(placing) && !passwordTried.includes(run);
}

// value: a run that places the device key, its key written `<key>`.
export function keyless(run: string): string {
    return run.replace(/ecdsa-sha2-nistp256 [A-Za-z0-9+/=]+$/u, 'ecdsa-sha2-nistp256 <key>');
}

// value: This Mac as `machines.list` answers it first on a Mac, its kind said, its id the word every caller keys it by,
// and on no other system.
export const thisMacHere =
    process.platform === 'darwin'
        ? [{ id: 'This Mac', kind: 'this-mac', name: 'This Mac', state: 'running' }]
        : [];

// value: the answer of `machines.list` that holds the machines given, This Mac first on a Mac.
export function listedHere(...machines: readonly string[]): string {
    const first = thisMacHere.map((row) => JSON.stringify(row));
    return `{"answer":{"machines":[${[...first, ...machines].join(',')}]}}`;
}

// value: the line `machines list` prints first for This Mac on a Mac, and nothing on any other system.
export const thisMacRow = process.platform === 'darwin' ? 'This Mac\trunning\n' : '';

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

// value: the answer to a machine made from `base`, an image of the ground no record of Spwn's names: the machine, then
// the sentence that says what Spwn does not know of its login.
export const madeByHand =
    '{"answer":{"id":"dev","name":"dev","state":"stopped","disk":50,"system":"linux","note":"Spwn did not make the image base and does not know how its login was set, so it will never remove or change a password it did not set."}}';
