import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { asked } from '../../../__tests__/__setup__/ground.ts';
import {
    alive,
    answers,
    endedWithin,
    following,
    homed,
    inTree,
    opened,
    pidOf,
    placed,
    soon,
    started,
    told,
    unmade,
} from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { inventory, moved, ownPath } from '../__setup__/kept.ts';

afterAll(async () => {
    await unmade();
});

// value: the marker the owner makes in the one account whose engine may run machines of its own, laid in a home of the
// proofs.
function marked(home: string): void {
    const folder = join(home, '.config', 'spwn-next');
    mkdirSync(folder, { mode: 0o700, recursive: true });
    writeFileSync(join(folder, 'own-machines'), '', { mode: 0o600 });
}

// invariant: the engine's own `tart` of a proof is a program of the system the proof runs on, built by the Bun that
// runs it from the source handed, laid where the engine finds its own copy, closed to others, with the sum its place
// records beside it, so the engine runs it as it runs the one it placed.
function ownTart(place: Place, source: string): void {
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
// `running` in the guest's folder until a stop or a shutdown opens it, a delete of a running guest is refused, and the
// guest's host key and address are fixed; every run is written down, word by word, in the file given.
function guests(runs: string): string {
    return [
        "import { appendFileSync, closeSync, constants, existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';",
        "import { join } from 'node:path';",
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
        "case 'run': { if (!there(last)) { refuse('VM \"' + last + '\" does not exist'); } const mark = join(at(last), 'running'); const made = Bun.spawnSync(['/usr/bin/mkfifo', '-m', '600', mark]); if (made.exitCode !== 0) { refuse(made.stderr.toString()); } readFileSync(mark); break; }",
        "case 'stop': { halt(last); break; }",
        "case 'delete': { const name = args[1] ?? ''; if (running(name)) { refuse('VM \"' + name + '\" is running'); } rmSync(at(name), { force: true, recursive: true }); break; }",
        "case 'exec': { const name = args[1] ?? ''; if (!there(name)) { refuse('VM \"' + name + '\" does not exist'); } if (!running(name)) { refuse('VM \"' + name + '\" is not running'); } const said = args.slice(2).join(' '); if (said.includes('poweroff') || said.includes('shutdown')) { halt(name); } if (said.includes('/etc/ssh/ssh_host_ed25519_key.pub')) { process.stdout.write('ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIG+bdEtsnK57StLhS+r8K/k6g/HkvwCSWkzXgEapIQ4Z root@guest' + nl); } break; }",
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
function madeByTheLife(name: string): boolean {
    return ownPath(name) || sshAndState.has(name);
}

// value: the prefix of a run that places the device's key in the guest's admin account, as root.
const placing = 'exec dev sudo -n -- /bin/';

// value: whether a run of `tart` is a step of the machine's life: not a list, and not the placing of the device's key
// in the guest's admin account.
function lived(run: string): boolean {
    return run !== '' && run !== 'list --format json' && !run.startsWith(placing);
}

// value: the runs that place this Mac's device key in a Linux guest's admin account, its line read as one word, which
// a start on a host that holds a device key adds (a Mac), and one without makes none of.
const keyPlaced =
    process.platform === 'darwin'
        ? [
              `${placing}mkdir -p /home/admin/.ssh`,
              `${placing}sh -c umask 077 && printf '%s\\n' "$1" > /home/admin/.ssh/authorized_keys sh ecdsa-sha2-nistp256 <key>`,
              `${placing}chown -R admin:admin /home/admin/.ssh`,
              `${placing}chmod 700 /home/admin/.ssh`,
          ]
        : [];

// value: a run that places the device key, its key written `<key>`.
function keyless(run: string): string {
    return run.replace(/ecdsa-sha2-nistp256 [A-Za-z0-9+/=]+$/u, 'ecdsa-sha2-nistp256 <key>');
}

// value: what the command line says when Spwn is not open.
const notOpen = 'Spwn is not open. Open it: spwn-next open\n';

// value: a `tart` that writes down every run of it, word by word, in the file given, and answers nothing.
function recording(runs: string): string {
    return `#!/bin/sh\necho "$*" >> '${runs}'\n`;
}

// value: whether the engine of that pid is gone and its socket with it, and a second engine takes its place at once,
// its lock left free; the second is ended by the end of its stdin.
async function goneAndFree(place: Place, pid: number): Promise<boolean> {
    const gone = await soon(() => !alive(pid) && !existsSync(place.socket));
    const again = opened(place.home);
    const taken = await soon(async () => await answers(place.socket));
    await again.stdin.end();
    return gone && taken && (await endedWithin(again)) === 0;
}

// value: the one line of a call asked of the engine on a connection of its own, read as the document it answers.
async function call(place: Place, line: string): Promise<string> {
    const answered = await asked(place.socket, line);
    const [said = ''] = answered.split('\n');
    return said;
}

describe('life', () => {
    // invariant: logs --follow answers the lines the engine wrote, then each line it writes after, as it comes, read
    // by the command line from the engine while it answers: the opening first, then a quit it refused while the follow
    // ran, and the follow ends when it is interrupted by Ctrl-C, with the status 130.
    test('testLogsFollowsTheLinesAsTheEngineWritesThem: the opening first, then the quit refused while it follows, and Ctrl-C ends it with 130', async () => {
        // Given - an engine open in its home
        const place = placed();
        const engine = opened(place.home);
        const opening = await soon(
            async () => (await answers(place.socket)) && pidOf(place) === engine.pid,
        );
        const pid = pidOf(place);
        const openedLine = `"from":"engine","says":"opened, pid ${String(pid)}"`;
        const refused = '"says":"engine.quit refused: confirmation.needed"';

        // When - the log is followed, a quit is asked without its word, then the follow is interrupted
        const follow = following(place.home, ['logs', '--follow']);
        const first = await soon(() => follow.said().includes(openedLine));
        const quit = told(place.home, ['quit']).exit;
        const after = await soon(() => follow.said().includes(refused));
        const [firstAnswer = ''] = follow.said().split('\n');
        const interrupted = await follow.interrupt();
        await engine.stdin.end();

        // Then - the opening came first, the refused quit after it in its own answer, and both ended well
        expect([
            opening,
            first,
            quit,
            after,
            firstAnswer.includes(refused),
            interrupted,
            await endedWithin(engine),
        ]).toStrictEqual([true, true, 2, true, false, 130, 0]);
    }, 60_000);

    // invariant: quit leaves the machines up. Quit asked without the word is refused and the engine keeps answering;
    // with the word, the engine stops none and ends cleanly, its socket removed and its lock free, and the command line
    // says Spwn is not open. The log the engine wrote holds its opening, the quit it refused and its quit. A `tart` first
    // on the PATH, and one at the place of the engine's own, write down every run of them, and none is written.
    test('testQuitLeavesTheMachinesUp: the quit without its word refused, the engine still answering, the quit with it stopping no machine and ending the engine, no tart run', async () => {
        // Given - an engine open in its home, a recording `tart` first on its PATH and at the place of its own
        const place = placed();
        const runs = join(homed(), 'tart-runs');
        const bin = homed();
        writeFileSync(join(bin, 'tart'), recording(runs), { mode: 0o755 });
        const own = join(place.data, 'tart', 'tart.app', 'Contents', 'MacOS');
        mkdirSync(own, { mode: 0o700, recursive: true });
        writeFileSync(join(own, 'tart'), recording(runs), { mode: 0o700 });
        const adds = { PATH: `${bin}:/usr/bin:/bin` };
        const engine = opened(place.home, adds);
        const opening = await soon(
            async () => (await answers(place.socket)) && pidOf(place) === engine.pid,
        );
        const pid = pidOf(place);

        // When - the quit is asked without its word, the engine asked again, then the quit asked with its word
        const steps = [['quit'], ['status'], ['quit', '--yes']].map((words) => {
            const said = told(place.home, words, adds);
            return [said.exit, words[0] === 'status' ? '' : said.stdout, said.stderr];
        });
        const ended = await endedWithin(engine);
        const free = await goneAndFree(place, pid);
        const after = told(place.home, ['status'], adds);
        const log = readFileSync(join(place.state, 'logs', 'engine.log'), 'utf8');

        // Then - refused, still answering, ended with no machine stopped, gone and free, and no tart ran
        expect([opening, steps]).toStrictEqual([
            true,
            [
                [
                    2,
                    '',
                    'the call destroys what is named above, and nothing confirmed it: Spwn closes, and what it shares from this Mac ends with it, while its machines keep running\n  repair: read what is lost, then run it again with --yes\n',
                ],
                [0, '', ''],
                [0, '{"data":{"stopped":[]},"citation":null,"machine":null}\n', ''],
            ],
        ]);
        expect([ended, free, after.exit, after.stderr]).toStrictEqual([0, true, 3, notOpen]);
        expect(
            [
                `engine\topened, pid ${String(pid)}`,
                'engine.quit refused: confirmation.needed',
                'engine\tquit',
            ].map((line) => log.includes(line)),
        ).toStrictEqual([true, true, true]);
        expect(existsSync(runs)).toBe(false);
    }, 60_000);

    // invariant: restart loses no call it took. A list of the machines whose `tart` takes a while is asked, restart is
    // asked while it is listed, and the list answers whole; restart answers once it has, with the pid of the engine,
    // which is the same process, answering again on its socket under the same lock, and which still ends cleanly at the
    // end of its stdin.
    test('testRestartLosesNoCallItTook: a list taken before the restart answers whole, and the engine comes back as the same process', async () => {
        // Given - a marked home whose engine's own `tart` writes its run down and takes a second and a half to list
        const place = placed();
        const runs = join(homed(), 'tart-runs');
        marked(place.home);
        ownTart(
            place,
            `import { appendFileSync } from 'node:fs';\nappendFileSync(${JSON.stringify(runs)}, process.argv.slice(2).join(' ') + '\\n');\nawait Bun.sleep(1500);\nprocess.stdout.write('[]\\n');\n`,
        );
        const adds = { PATH: '/usr/bin:/bin' };
        const engine = opened(place.home, adds);
        const opening = await soon(async () => await answers(place.socket));
        const pid = pidOf(place);

        // When - the machines are listed, restart is asked while `tart` lists them, and the engine is asked again
        const listing = call(place, '{"call":"machines.list","input":{}}');
        const listed = await soon(() => existsSync(runs));
        const restart = told(place.home, ['restart'], adds);
        const taken = await listing;
        const back = await soon(async () => await answers(place.socket));
        const again = await call(place, '{"call":"machines.list","input":{}}');
        const samePid = pidOf(place);
        await engine.stdin.end();
        const ended = await endedWithin(engine);
        const free = await goneAndFree(place, pid);

        // Then - the list answered whole, restart answered the same pid, which answers again and ends cleanly
        expect([opening, listed, restart, taken, back, samePid, again, ended, free]).toStrictEqual([
            true,
            true,
            {
                exit: 0,
                stderr: '',
                stdout: `{"data":{"pid":${String(pid)}},"citation":null,"machine":null}\n`,
            },
            '{"answer":{"machines":[]}}',
            true,
            pid,
            '{"answer":{"machines":[]}}',
            0,
            true,
        ]);
    }, 60_000);

    // invariant: a machine's whole life, made, started, listed, stopped and deleted, runs on the engine's own `tart` in
    // the engine's own folder of machines, and leaves the tree another program keeps in the home byte for byte as it
    // was, nothing new written outside the engine's four folders but the owner's ssh folder, its file of logins and the
    // root of state; the device key is placed in the guest by exactly its four runs on a Mac, and by none elsewhere.
    test("testAMachinesWholeLifeLeavesTheReleasedTreeAsItWas: made, started, listed, stopped and deleted on the engine's own tart, and another program's tree is left as it was", async () => {
        // Given - a marked home holding another program's tree, the engine's own `tart` and an image of this Mac
        const place = placed();
        const runs = join(homed(), 'tart-runs');
        marked(place.home);
        ownTart(place, guests(runs));
        const base = join(place.machines, 'vms', 'base');
        mkdirSync(base, { mode: 0o700, recursive: true });
        writeFileSync(join(base, 'config.json'), '{"os":"linux"}', { mode: 0o600 });
        for (const [name, content] of [
            ['.local/share/other/machines/lab', 'running'],
            ['.local/share/other/tart', '#!/bin/sh\n'],
            ['.config/other/settings.yaml', 'theme: dark\n'],
        ] as const) {
            mkdirSync(join(place.home, name, '..'), { mode: 0o700, recursive: true });
            writeFileSync(join(place.home, name), content, { mode: 0o600 });
        }
        const before = inventory(place.home);
        const engine = opened(place.home, {
            PATH: '/usr/bin:/bin',
            SPWN_MACHINES_HYPERVISOR: 'tart',
        });
        const opening = await soon(async () => await answers(place.socket));

        // When - a machine is made from the image, started, listed, stopped, listed, deleted and listed again
        const said = [];
        for (const line of [
            '{"call":"machines.create","input":{"name":"dev","image":"base"}}',
            '{"call":"machines.start","input":{"name":"dev"}}',
            '{"call":"machines.list","input":{}}',
            '{"call":"machines.stop","input":{"machine":"dev"},"confirmed":true}',
            '{"call":"machines.list","input":{}}',
            '{"call":"machines.delete","input":{"name":"dev"},"typed":"dev"}',
            '{"call":"machines.list","input":{}}',
        ]) {
            said.push(await call(place, line));
        }
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - each step answered, the engine ended, and nothing of the other tree moved
        expect([opening, said, ended]).toStrictEqual([
            true,
            [
                '{"answer":{"name":"dev","state":"stopped","disk":50}}',
                '{"answer":{"name":"dev","state":"running"}}',
                '{"answer":{"machines":[{"name":"dev","state":"running","disk":50}]}}',
                '{"answer":{"name":"dev","state":"stopped"}}',
                '{"answer":{"machines":[{"name":"dev","state":"stopped","disk":50}]}}',
                '{"answer":{"name":"dev"}}',
                '{"answer":{"machines":[]}}',
            ],
            0,
        ]);
        const ran = readFileSync(runs, 'utf8').split('\n');
        expect([
            moved(before, inventory(place.home), madeByTheLife),
            ran.filter((run) => run.startsWith(placing)).map((run) => keyless(run)),
            ran.filter((run) => lived(run)),
        ]).toStrictEqual([
            [],
            keyPlaced,
            [
                'clone base dev',
                'set dev --random-mac',
                `run --no-graphics --serial-path ${join(place.data, 'consoles', 'dev')} dev`,
                'exec dev /bin/cat /etc/ssh/ssh_host_ed25519_key.pub',
                'exec dev sudo -n -- systemctl --no-block poweroff',
                'delete dev',
            ],
        ]);
    }, 60_000);

    // invariant: doctor names each leftover of Spwn's own with its repair, and touches none: a socket left at the
    // engine's place that answers nobody is said, after the command the PATH of the proof does not hold and before the
    // checks that wait for Spwn open, and the home keeps every path as it was.
    test('testDoctorNamesALeftoverSocket: with Spwn closed, doctor says the command off the PATH, the socket that answers nobody and Spwn not open, and changes nothing', async () => {
        // Given - the engine's folder of state, closed to others, holding a socket whose listener was killed
        const place = placed();
        mkdirSync(place.state, { mode: 0o700, recursive: true });
        const listener = started(place.home, [
            process.execPath,
            '-e',
            `Bun.listen({ socket: { data: () => undefined }, unix: ${JSON.stringify(place.socket)} }); setInterval(() => undefined, 1000);`,
        ]);
        const bound = await soon(() => existsSync(place.socket));
        listener.kill('SIGKILL');
        await listener.exited;
        const before = inventory(place.home);

        // When - doctor is asked with Spwn closed
        const said = told(place.home, ['doctor']);

        // Then - the three findings in their order, each with its repair, and nothing of the home moved
        expect([bound, said, moved(before, inventory(place.home), () => false)]).toStrictEqual([
            true,
            {
                exit: 0,
                stderr: '',
                stdout: `{"data":{"findings":[${[
                    '{"check":"install","says":"no program named spwn-next is on PATH, so a terminal cannot run Spwn","repair":"put the folder of Spwn\'s command on PATH, then run doctor again"}',
                    `{"check":"socket","says":"a socket is left at the place of the engine, and no engine answers on it: ${place.socket}","repair":"open Spwn: its engine removes a socket that answers nobody before it binds its own"}`,
                    '{"check":"open","says":"Spwn is not open, so the program that runs its machines, its permissions, its needs and the link to each paired Mac are not checked","repair":"open Spwn, then run doctor again"}',
                ].join(',')}]},"citation":null,"machine":null}\n`,
            },
            [],
        ]);
    }, 60_000);

    // invariant: an engine in a home that holds no marker of its owner composes nothing of its own hypervisor: each
    // call on its machines is refused with its sentence, what it names and its repair, and nothing of the hypervisor is
    // placed, no guest made in its folder of machines and nothing written in the owner's ssh files.
    test("testTheEnginesOwnHypervisorIsRefusedWithoutTheMarker: a home with no marker refuses the machines' calls naming the marker, and nothing of the hypervisor is placed", async () => {
        // Given - an engine configured for its own `tart` in a home with no marker
        const place = placed();
        const engine = opened(place.home, { SPWN_MACHINES_HYPERVISOR: 'tart' });
        const opening = await soon(async () => await answers(place.socket));

        // When - its machines are listed, and one is made
        const refusals = [
            await call(place, '{"call":"machines.list","input":{}}'),
            await call(
                place,
                '{"call":"machines.create","input":{"name":"dev","image":"base"},"yes":true}',
            ),
        ];
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - each refused naming the marker and its repair, and no tart, no guest and no ssh file was made
        const refused = [
            '{"failure":{',
            '"holds":{"code":"machine.unmarked","type":"refused","when":"the engine runs machines of its own, on its own tart, only in an account whose owner made the file ~/.config/spwn-next/own-machines, and this home holds none, so nothing of the hypervisor was composed","repair":"make the file ~/.config/spwn-next/own-machines in the account whose engine may run machines of its own","subject":"~/.config/spwn-next/own-machines","said":"system.no-folder: .config/spwn-next/own-machines"',
        ];
        expect([
            opening,
            refusals.map((said) => refused.map((part) => said.includes(part))),
            ended,
        ]).toStrictEqual([
            true,
            [
                [true, true],
                [true, true],
            ],
            0,
        ]);
        expect([
            existsSync(join(place.data, 'tart')),
            existsSync(place.machines) ? readdirSync(place.machines) : [],
            existsSync(join(place.home, '.ssh')),
        ]).toStrictEqual([false, [], false]);
    }, 60_000);
});
