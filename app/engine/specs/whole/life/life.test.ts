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
    told,
    unmade,
} from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';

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
