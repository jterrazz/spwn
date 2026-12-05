import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
    answers,
    endedWithin,
    following,
    homed,
    opened,
    pidOf,
    placed,
    soon,
    told,
    unmade,
} from '../__setup__/homes.ts';
import { inventory, moved } from '../__setup__/kept.ts';
import {
    call,
    goneAndFree,
    guests,
    keyless,
    keyPlaced,
    listedHere,
    lived,
    madeByTheLife,
    marked,
    notOpen,
    ownTart,
    placesTheKey,
    recording,
} from '../__setup__/life.ts';

afterAll(async () => {
    await unmade();
});

// value: what a call still unanswered once the proof stopped waiting for it says.
async function heldPast(ms: number): Promise<string> {
    await Bun.sleep(ms);
    return 'held';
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
            listedHere(),
            true,
            pid,
            listedHere(),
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
                '{"answer":{"id":"dev","name":"dev","state":"stopped","disk":50}}',
                '{"answer":{"id":"dev","name":"dev","state":"running"}}',
                listedHere('{"id":"dev","name":"dev","state":"running","disk":50}'),
                '{"answer":{"id":"dev","name":"dev","state":"stopped"}}',
                listedHere('{"id":"dev","name":"dev","state":"stopped","disk":50}'),
                '{"answer":{"id":"dev","name":"dev"}}',
                listedHere(),
            ],
            0,
        ]);
        const ran = readFileSync(runs, 'utf8').split('\n');
        expect([
            moved(before, inventory(place.home), madeByTheLife),
            ran.filter((run) => placesTheKey(run)).map((run) => keyless(run)),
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

    // invariant: the owner's case of LONG-ACTIONS, on the built engine: while a machine is made and its `tart clone`
    // holds, the images, a page and the engine's status are each read within 500 ms, never refused busy, and the
    // machine is made once the clone is let go (plan amendment 160, JUDGEMENT-2026-12-05 section 1.6, L1a).
    test('testAReadAnswersWhileAMachineIsMade: the images, a page and the status each answer within 500 ms while a held tart clone makes a machine', async () => {
        // Given - a marked home whose engine's own `tart` holds each clone until the proof lets it go, and an image
        const place = placed();
        const runs = join(homed(), 'tart-runs');
        const release = join(place.machines, 'release');
        marked(place.home);
        ownTart(
            place,
            guests(runs).replace(
                "case 'clone': {",
                `case 'clone': { while (!existsSync(${JSON.stringify(release)})) { Bun.sleepSync(20); }`,
            ),
        );
        const base = join(place.machines, 'vms', 'base');
        mkdirSync(base, { mode: 0o700, recursive: true });
        writeFileSync(join(base, 'config.json'), '{"os":"linux"}', { mode: 0o600 });
        const engine = opened(place.home, {
            PATH: '/usr/bin:/bin',
            SPWN_MACHINES_HYPERVISOR: 'tart',
        });
        const opening = await soon(async () => await answers(place.socket));

        // When - a machine is made, and while its clone holds, three reads are asked, each timed to its answer
        const making = call(
            place,
            '{"call":"machines.create","input":{"name":"dev","image":"base"}}',
        );
        const cloning = await soon(
            () => existsSync(runs) && readFileSync(runs, 'utf8').includes('clone base dev'),
        );
        const reads = await Promise.all(
            [
                '{"call":"images.list","input":{}}',
                '{"call":"pages.read","input":{"page":"machine/overview"}}',
                '{"call":"engine.status","input":{}}',
            ].map(async (line) => {
                const asked = Bun.nanoseconds();
                const answer = await Promise.race([call(place, line), heldPast(3000)]);
                return [answer.startsWith('{"answer":'), Bun.nanoseconds() - asked < 500_000_000];
            }),
        );
        const held = !existsSync(join(place.machines, 'vms', 'dev', 'config.json'));
        writeFileSync(release, '', { mode: 0o600 });
        const made = await making;
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the clone held while each read answered within 500 ms, then the machine was made
        expect([opening, cloning, reads, held, made, ended]).toStrictEqual([
            true,
            true,
            [
                [true, true],
                [true, true],
                [true, true],
            ],
            true,
            '{"answer":{"id":"dev","name":"dev","state":"stopped","disk":50}}',
            0,
        ]);
    }, 60_000);

    // invariant: LONG-ACTIONS section 7 test 2 as L1b holds it, on the built engine: while `images.update` of an image
    // this build pins holds in its `tart clone`, the machines, the images and a page are each read within 500 ms, a
    // machine is made from another image and answers, and the fetch then ends (plan amendment 160, L1b).
    test('testAMachineIsMadeWhileAnImageIsFetched: reads answer within 500 ms and a machine is made from base while a held tart clone fetches macos', async () => {
        // Given - a marked home whose engine's own `tart` holds each pull from the registry until the proof lets it go
        const place = placed();
        const runs = join(homed(), 'tart-runs');
        const release = join(place.machines, 'release');
        marked(place.home);
        ownTart(
            place,
            guests(runs).replace(
                "case 'clone': {",
                `case 'clone': { if ((args[1] ?? '').startsWith('ghcr.io/')) { while (!existsSync(${JSON.stringify(release)})) { Bun.sleepSync(20); } mkdirSync(at(args[2] ?? ''), { mode: 0o700, recursive: true }); writeFileSync(join(at(args[2] ?? ''), 'config.json'), '{"os":"darwin"}', { mode: 0o600 }); break; }`,
            ),
        );
        const base = join(place.machines, 'vms', 'base');
        mkdirSync(base, { mode: 0o700, recursive: true });
        writeFileSync(join(base, 'config.json'), '{"os":"linux"}', { mode: 0o600 });
        const engine = opened(place.home, {
            PATH: '/usr/bin:/bin',
            SPWN_MACHINES_HYPERVISOR: 'tart',
        });
        const opening = await soon(async () => await answers(place.socket));

        // When - macos is fetched, and while its clone holds, three reads and a make from base are asked
        const fetching = call(place, '{"call":"images.update","input":{"image":"macos"}}');
        const pulling = await soon(
            () => existsSync(runs) && readFileSync(runs, 'utf8').includes('clone ghcr.io/'),
        );
        const reads = await Promise.all(
            [
                '{"call":"machines.list","input":{}}',
                '{"call":"images.list","input":{}}',
                '{"call":"pages.read","input":{"page":"machine/overview"}}',
            ].map(async (line) => {
                const asked = Bun.nanoseconds();
                const answer = await Promise.race([call(place, line), heldPast(3000)]);
                return [answer.startsWith('{"answer":'), Bun.nanoseconds() - asked < 500_000_000];
            }),
        );
        const made = await Promise.race([
            call(place, '{"call":"machines.create","input":{"name":"dev","image":"base"}}'),
            heldPast(10_000),
        ]);
        const held = !existsSync(join(place.machines, 'vms', 'macos', 'config.json'));
        writeFileSync(release, '', { mode: 0o600 });
        const fetched = await fetching;
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the pull held while each read answered within 500 ms and dev was made, then macos was fetched
        expect([opening, pulling, reads, made, held, fetched, ended]).toStrictEqual([
            true,
            true,
            [
                [true, true],
                [true, true],
                [true, true],
            ],
            '{"answer":{"id":"dev","name":"dev","state":"stopped","disk":50}}',
            true,
            '{"answer":{"current":[],"fetched":["macos"]}}',
            0,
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

    // invariant: on a Mac the tree names This Mac first whether the home holds the marker or not, and the refusal of
    // the marker is a group beside it; off a Mac the tree lists no machine, as every reader of the names meets none
    // there (plan amendment 144, GUI-A (2)).
    test('the tree of a home with no marker names This Mac first on a Mac, the refusal of the marker beside it, and no machine elsewhere', async () => {
        // Given - an engine configured for its own `tart` in a home with no marker
        const place = placed();
        const engine = opened(place.home, { SPWN_MACHINES_HYPERVISOR: 'tart' });
        const opening = await soon(async () => await answers(place.socket));

        // When - the tree is read
        const tree = await call(place, '{"call":"navigation.read","input":{}}');
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - after the pages that open the tree, This Mac then the refusal on a Mac; an empty group of machines
        // Then - elsewhere
        const mac = process.platform === 'darwin';
        const why =
            '"unread":{"why":"the engine runs machines of its own, on its own tart, only in an account';
        const said = mac
            ? `{"entries":[{"label":"This Mac","mark":"mac","nested":false`
            : '{"entries":[],"title":"Machines"}';
        expect([opening, tree.includes(said), tree.includes(why), ended]).toStrictEqual([
            true,
            true,
            mac,
            0,
        ]);
    }, 60_000);
});
