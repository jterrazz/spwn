import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
    actionsOf,
    call,
    goneAndFree,
    guestAccess,
    guestOwnKey,
    guests,
    holding,
    listedHere,
    madeByHand,
    madeByTheLife,
    ownTart,
    recording,
} from '../__setup__/life.ts';

afterAll(async () => {
    await unmade();
});

// value: how many times the manager of a proof, which writes a line as it begins, was run.
function begun(runs: string): number {
    return existsSync(runs) ? readFileSync(runs, 'utf8').split('\n').length - 1 : 0;
}

// value: what a call still unanswered once the proof stopped waiting for it says.
async function heldPast(ms: number): Promise<string> {
    await Bun.sleep(ms);
    return 'held';
}

describe('life', () => {
    // invariant: logs --follow answers the lines the engine wrote, then each line it writes after, as it comes, read
    // by the command line from the engine while it answers, each answer as data: the opening first, then a quit it refused while the follow
    // ran, and the follow ends when it is interrupted by Ctrl-C, with the status 130.
    test('testLogsFollowsTheLinesAsTheEngineWritesThem: the opening first, then the quit refused while it follows, and Ctrl-C ends it with 130', async () => {
        // Given - an engine open in its home
        const place = placed();
        const engine = opened(place.home);
        const opening = await soon(async () => await holding(place, engine));
        const pid = pidOf(place);
        const openedLine = `"from":"engine","says":"opened, pid ${String(pid)}"`;
        const refused = '"says":"engine.quit refused: confirmation.needed';

        // When - the log is followed, a quit is asked without its word, then the follow is interrupted
        const follow = following(place.home, ['logs', '--follow', '--json']);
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
    test(
        'testQuitLeavesTheMachinesUp: the quit without its word refused, the engine still answering, the quit with it stopping no machine and ending the engine, no tart run',
        quitPreservesMachines,
        60_000,
    );

    // invariant: restart loses no call it took. A list of the machines whose `tart` takes a while is asked, restart is
    // asked while it is listed, and the list answers whole; restart answers once it has, with the pid of the engine,
    // which is the same process, answering again on its socket under the same lock, and which still ends cleanly at the
    // end of its stdin.
    test(
        'testRestartLosesNoCallItTook: a list taken before the restart answers whole, and the engine comes back as the same process',
        restartDrainsCalls,
        60_000,
    );

    // invariant: a machine's whole life, made, started, listed, stopped and deleted, runs on the engine's own `tart` in
    // the engine's own folder of machines, and leaves the tree another program keeps in the home byte for byte as it
    // was, nothing new written outside the engine's four folders but the owner's ssh folder, its file of logins and the
    // root of state. On a Mac the four runs placing the device key precede a single check of the base password.
    // The guest refuses it. No attempt to change the password may follow.
    test(
        "testAMachinesWholeLifeLeavesTheReleasedTreeAsItWas: made, started, listed, stopped and deleted on the engine's own tart, and another program's tree is left as it was",
        releasedTree,
        60_000,
    );

    // invariant: on the built engine: while a machine is made and its `tart clone` holds, the images, a page and the
    // engine's status are each read, never refused busy, the clone still held at each answer, and the machine is made
    // once let go.
    test(
        'testAReadAnswersWhileAMachineIsMade: the images, a page and the status each answer while a held tart clone makes a machine',
        concurrentReads,
        120_000,
    );

    // invariant: on a Mac the tree names This Mac first in any home, and no group of it carries a remedy to set the
    // account up, since there is no marker to make; off a Mac the tree names no This Mac.
    test(
        'the tree of a fresh home names This Mac first on a Mac, and never names a marker nor setup.own',
        freshTree,
        60_000,
    );
});

async function quitPreservesMachines(): Promise<void> {
    // Given - an engine with its own guest manager
    const place = placed();
    const runs = join(homed(), 'tart-runs');
    const bin = homed();
    writeFileSync(join(bin, 'tart'), recording(runs), { mode: 0o755 });
    const own = join(place.data, 'tart', 'tart.app', 'Contents', 'MacOS');
    mkdirSync(own, { mode: 0o700, recursive: true });
    writeFileSync(join(own, 'tart'), recording(runs), { mode: 0o700 });
    const adds = { PATH: `${bin}:/usr/bin:/bin` };
    const engine = opened(place.home, adds);
    const opening = await soon(async () => await holding(place, engine));
    const pid = pidOf(place);

    // When - request a quit, check status and confirm the quit
    const steps = [['quit'], ['status'], ['quit', '--yes']].map((words) => {
        const said = told(place.home, words, adds);
        return [said.exit, words[0] === 'status' ? '' : said.stdout, said.stderr];
    });
    const ended = await endedWithin(engine);
    const free = await goneAndFree(place, pid);
    const after = told(place.home, ['status'], adds);
    const log = readFileSync(join(place.state, 'logs', 'engine.log'), 'utf8');

    // Then - only the confirmed quit closes the engine, releases its socket and leaves all guests alone
    expect([opening, steps]).toStrictEqual([
        true,
        [
            [
                2,
                '',
                'nothing ran: the call waits for your yes to what it does: Spwn closes, and what it shares from this Mac ends with it, while its machines keep running\n  repair: read what it does, then run it again with --yes\n',
            ],
            [0, '', ''],
            [0, 'stopped\nnone\n', ''],
        ],
    ]);
    expect([ended, free, after.exit, after.stderr, after.stdout]).toStrictEqual([
        0,
        true,
        0,
        '',
        `open\tno\npid\t0\nsocket\t${place.socket}\n`,
    ]);
    expect(
        [
            `engine\topened, pid ${String(pid)}`,
            'engine.quit refused: confirmation.needed',
            'engine\tquit',
        ].map((line) => log.includes(line)),
    ).toStrictEqual([true, true, true]);
    expect(existsSync(runs)).toBe(false);
}

async function restartDrainsCalls(): Promise<void> {
    // Given - a guest listing held open by the manager, and the first beat of the engine, which lists by itself, past
    const place = placed();
    const runs = join(homed(), 'tart-runs');
    ownTart(
        place,
        `import { appendFileSync } from 'node:fs';\nappendFileSync(${JSON.stringify(runs)}, process.argv.slice(2).join(' ') + '\\n');\nawait Bun.sleep(1500);\nprocess.stdout.write('[]\\n');\n`,
    );
    const adds = { PATH: '/usr/bin:/bin' };
    const engine = opened(place.home, adds);
    const opening = await soon(async () => await holding(place, engine));
    const pid = pidOf(place);
    const beaten = await soon(() => begun(runs) === 1);

    // When - restart the engine while the listing asked is in progress
    const listing = call(place, '{"call":"machines.list","input":{}}');
    const listed = await soon(() => begun(runs) === 2);
    const restart = told(place.home, ['restart'], adds);
    const taken = await listing;
    const back = await soon(async () => await answers(place.socket));
    const again = await call(place, '{"call":"machines.list","input":{}}');
    const samePid = pidOf(place);
    await engine.stdin.end();
    const ended = await endedWithin(engine);
    const free = await goneAndFree(place, pid);

    // Then - the first listing finishes and the same process serves a second complete answer
    expect([
        opening,
        beaten,
        listed,
        restart,
        taken,
        back,
        samePid,
        again,
        ended,
        free,
    ]).toStrictEqual([
        true,
        true,
        true,
        {
            exit: 0,
            stderr: '',
            stdout: `pid\t${String(pid)}\n`,
        },
        listedHere(),
        true,
        pid,
        listedHere(),
        0,
        true,
    ]);
}

async function releasedTree(): Promise<void> {
    // Given - another installation and a base image in the same home
    const place = placed();
    const runs = join(homed(), 'tart-runs');
    ownTart(place, guests(runs, '\0'));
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

    // When - create, start, list, stop and delete a guest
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

    // Then - the guest lifecycle uses the private manager and leaves the other installation intact
    expect([opening, said, ended]).toStrictEqual([
        true,
        [
            madeByHand,
            '{"answer":{"id":"dev","name":"dev","state":"running"}}',
            listedHere('{"id":"dev","name":"dev","state":"running","disk":50,"system":"linux"}'),
            '{"answer":{"id":"dev","name":"dev","state":"stopped"}}',
            listedHere('{"id":"dev","name":"dev","state":"stopped","disk":50,"system":"linux"}'),
            '{"answer":{"id":"dev","name":"dev"}}',
            listedHere(),
        ],
        0,
    ]);
    expect(moved(before, inventory(place.home), madeByTheLife)).toStrictEqual([]);
    expect(actionsOf(runs)).toStrictEqual([
        'clone base dev',
        'set dev --random-mac',
        'run --no-graphics --serial-path /dev/fd/0 dev',
        ...guestOwnKey,
        'exec dev /bin/cat /etc/ssh/ssh_host_ed25519_key.pub',
        'exec dev /bin/sync',
        ...guestAccess,
        'exec dev sudo -n -- systemctl --no-block poweroff',
        'delete dev',
    ]);
}

async function concurrentReads(): Promise<void> {
    // Given - a base image whose clone waits for a signal
    const place = placed();
    const runs = join(homed(), 'tart-runs');
    const release = join(place.machines, 'release');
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

    // When - read the images, page and status while creating dev
    const making = call(place, '{"call":"machines.create","input":{"name":"dev","image":"base"}}');
    const cloning = await soon(
        () => existsSync(runs) && readFileSync(runs, 'utf8').includes('clone base dev'),
    );
    const reads = await Promise.all(
        [
            '{"call":"images.list","input":{}}',
            '{"call":"pages.read","input":{"page":"machine/overview"}}',
            '{"call":"engine.status","input":{}}',
        ].map(async (line) => {
            const answer = await Promise.race([call(place, line), heldPast(20_000)]);
            const holds = !existsSync(join(place.machines, 'vms', 'dev', 'config.json'));
            return [answer.startsWith('{"answer":'), holds];
        }),
    );
    const held = !existsSync(join(place.machines, 'vms', 'dev', 'config.json'));
    writeFileSync(release, '', { mode: 0o600 });
    const made = await making;
    await engine.stdin.end();
    const ended = await endedWithin(engine);

    // Then - all reads finish before the clone is released and the guest is then created
    expect([opening, cloning, reads, held, made, ended]).toStrictEqual([
        true,
        true,
        [
            [true, true],
            [true, true],
            [true, true],
        ],
        true,
        madeByHand,
        0,
    ]);
}

async function freshTree(): Promise<void> {
    // Given - a new engine with no ownership marker
    const place = placed();
    const engine = opened(place.home);
    const opening = await soon(async () => await answers(place.socket));

    const tree = await call(place, '{"call":"navigation.read","input":{}}');
    await engine.stdin.end();
    const ended = await endedWithin(engine);

    const mac = process.platform === 'darwin';

    // Then - only macOS lists This Mac first and no platform offers the retired setup step
    expect([
        opening,
        tree.includes('{"entries":[{"label":"This Mac","mark":"mac","nested":false'),
        tree.includes('setup.own'),
        tree.includes('machine.unmarked'),
        tree.includes('own-machines'),
        ended,
    ]).toStrictEqual([true, mac, false, false, false, 0]);
}
