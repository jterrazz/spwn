import { background, newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { defineSystem, settled, systemOf, ubuntu } from '@spwn/core/engine/extensiontest/systems';
import { servers } from '@spwn/extensions/servers';

const none = '{"servers":[]}\n';
const health = 'http://127.0.0.1:50080/health';
const listening = [{ address: '127.0.0.1', http: 200, port: 50_080 }];

// value: an Ubuntu machine that answers, on whose loopback a process answers 200 at port 50080, so a check of that URL
// answers healthy; a check of a host of `.invalid` resolves to nothing, so it is silent.
function web(): Machine {
    const system = systemOf(defineSystem({ ...ubuntu, ground: { ...ubuntu.ground, listening } }));
    return newMachine('web', servers()).on(system);
}

async function enabled(machine: Machine, check: string): Promise<string> {
    const given = check === '' ? [] : ['--check', check];
    const [, answered] = await machine.command(
        'servers',
        'enable',
        '--on',
        'web',
        ...given,
        '--confirm',
        'web',
    );
    return answered;
}

async function listed(machine: Machine): Promise<string> {
    const [, answered] = await machine.command('servers', 'list', '--on', 'web');
    return answered;
}

function server(check: string, up: boolean, said: string, on = true): string {
    return `{"machine":"web","server":${String(on)},"check":"${check}","up":${String(up)},"health":"${said}","runs":true,"kept":"${on ? 'kept' : 'off'}","next":"","why":""}`;
}

describe('servers', () => {
    afterEach(settled);

    test('testAMachineIsNoServerUntilItIsEnabled: the list of a machine never enabled answers none, and runs nothing on it', async () => {
        // Given - a machine never enabled
        const machine = web();

        // When - its servers are listed
        const got = await machine.command('servers', 'list', '--on', 'web');

        // Then - none is, and nothing ran
        expect([got, machine.ran]).toStrictEqual([[0, none, ''], []]);
    });

    test("testAnEnableAsksTheMachinesNameTyped: an enable asked without the machine's name, with yes or with another name, changes nothing", async () => {
        // Given - a machine never enabled, and three enables it does not confirm
        const machine = web();
        const cases = [
            [
                ['servers', 'enable', '--on', 'web'],
                'confirmation.name-needed: the machine is marked as a server',
            ],
            [['servers', 'enable', '--on', 'web', '--yes'], 'command.bad-usage'],
            [['servers', 'enable', '--on', 'web', '--confirm', 'db'], 'confirmation.mismatch: db'],
        ] as const;

        // When - each is asked
        const asked = [];
        for (const [args, prefix] of cases) {
            const [exit, , refused] = await machine.command(...args);
            asked.push([exit === 0, refused.startsWith(prefix)]);
        }
        const after = await listed(machine);

        // Then - each is refused as its word says, and the machine is still no server
        expect([asked, after]).toStrictEqual([cases.map(() => [false, true]), none]);
    });

    test('testAnEnabledServerIsListedWithItsHealth: an enable confirmed by the name makes a server, keeps its check, and says whether both answer', async () => {
        // Given - a machine whose loopback answers its check
        const machine = web();

        // When - it is enabled with that check, then listed
        const got = await machine.command(
            'servers',
            'enable',
            '--on',
            'web',
            '--check',
            health,
            '--confirm',
            'web',
        );
        const after = await listed(machine);

        // Then - it is a server whose check answers, and the list says so
        const one = server(health, true, 'answers');
        expect([got, after]).toStrictEqual([[0, `${one}\n`, ''], `{"servers":[${one}]}\n`]);
    });

    test('testAnAnswerNeverCarriesACheckQueryNorFragment: the query and the fragment of a check are asked of the machine and kept, and no answer says either', async () => {
        // Given - a machine, and a check whose query holds a token and whose fragment holds another
        const machine = web();
        const secret = `${health}?token=hunter2#key=opensesame`;

        // When - it is enabled with that check, listed, disabled, then enabled again with no check
        const made = await enabled(machine, secret);
        const read = await listed(machine);
        const [, unmade] = await machine.command('servers', 'disable', '--on', 'web', '--yes');
        const answered = [made, read, unmade, await enabled(machine, '')];

        // Then - each answer says the check to its path alone, and the machine was asked the whole URL each time
        const one = server(health, true, 'answers');
        expect([
            answered,
            answered.filter((said) => /hunter2|opensesame|[#?]/u.test(said)),
            machine.ran.filter((ran) => ran.startsWith('curl ')),
        ]).toStrictEqual([
            [
                `${one}\n`,
                `{"servers":[${one}]}\n`,
                `${server(health, true, 'answers', false)}\n`,
                `${one}\n`,
            ],
            [],
            Array.from({ length: 4 }, () => `curl -fsS -o /dev/null --max-time 5 -- ${secret}`),
        ]);
    });

    test('testACheckGivenAgainReplacesTheOneKept: a check given again replaces the one kept, one that is silent is said, and an enable with none keeps it', async () => {
        // Given - a server whose check answers
        const machine = web();
        await enabled(machine, health);

        // When - it is given a check that is silent, then enabled with no check
        const replaced = await enabled(machine, 'db.invalid:5432');
        const again = await enabled(machine, '');

        // Then - the new check is kept and said silent, kept again with none given, and nothing but reads ran
        const reads = ['true', 'curl ', '/usr/bin/nc '];
        expect([
            replaced,
            again.includes('"check":"db.invalid:5432"'),
            machine.ran.filter((ran) => !reads.some((read) => ran.startsWith(read))),
        ]).toStrictEqual([`${server('db.invalid:5432', true, 'silent')}\n`, true, []]);
    });

    test('testACheckThatIsNoneChangesNothing: a check that is none is refused before anything changes', async () => {
        // Given - a machine never enabled
        const machine = web();

        // When - it is enabled with a check that reads as an option
        const got = await machine.command(
            'servers',
            'enable',
            '--on',
            'web',
            '--check',
            '-e:80',
            '--confirm',
            'web',
        );
        const after = await listed(machine);

        // Then - it is refused, still no server, and nothing ran
        expect([got, after, machine.ran]).toStrictEqual([
            [2, '', 'servers.bad-check: web'],
            none,
            [],
        ]);
    });

    test('testAServerThatDoesNotAnswerIsUnreached: a server whose machine does not answer is listed unreached, its check not asked', async () => {
        // Given - a server whose machine then stops answering
        const machine = web();
        await enabled(machine, health);
        machine.unplug();

        // When - its servers are listed
        const got = await listed(machine);

        // Then - it is listed, unreached
        expect(got).toBe(`{"servers":[${server(health, false, 'unreached')}]}\n`);
    });

    test('testAStoppedServerSaysHowItIsKept: a stopped server runs nothing, and says when it is tried next and why it is down', async () => {
        // Given - a server that is stopped, waiting for its next try, and one its owner stopped
        const next = '2026-12-22T14:05:00.000Z';
        const why = 'it started, then stopped again by itself';
        const down = web();
        down.turning.stopped({ next, why, word: 'running' });
        const left = web();
        left.turning.stopped({ word: 'stopped' });
        await enabled(down, '');
        await enabled(left, '');

        // When - each is listed
        const said = [await listed(down), await listed(left)];

        // Then - the first says its next try, the second that it is left stopped, and no command ran on either
        const rest = '"check":"","up":false,"health":"unreached","runs":false';
        expect([said, down.ran, left.ran]).toStrictEqual([
            [
                `{"servers":[{"machine":"web","server":true,${rest},"kept":"kept","next":"${next}","why":"${why}"}]}\n`,
                `{"servers":[{"machine":"web","server":true,${rest},"kept":"stopped","next":"","why":""}]}\n`,
            ],
            [],
            [],
        ]);
    });

    test('testAServerKeptForEveryMachineIsNotKeptRunning: a choice made for every machine marks a server and keeps none', async () => {
        // Given - a machine that is a server by the choice made for every machine
        const machine = web().chosenEverywhere(true);

        // When - it is listed, then enabled itself
        const everywhere = await listed(machine);
        const own = await enabled(machine, '');

        // Then - only the yes to that one has it kept
        expect([
            everywhere.includes('"kept":"unapproved"'),
            own.includes('"kept":"kept"'),
        ]).toStrictEqual([true, true]);
    });

    test('testThreeSilentChecksAreANeed: two say nothing, the third is said, a gap starts the count again, an answer clears it', async () => {
        // Given - a server whose check is silent, watched by the clock of its engine
        const machine = web();
        await enabled(machine, 'db.invalid:5432');
        const [job] = servers().jobs ?? [];
        const [check] = servers().checks ?? [];
        const found: number[] = [];
        const watch = async (minute: number): Promise<void> => {
            await job?.run(background(), machine, new Date(minute * 60_000));
            const needs = await check?.read(background(), machine);
            found.push(needs?.length ?? -1);
        };

        // When - it is asked three times, once more an hour later, then given a check that answers
        await watch(1);
        await watch(2);
        await watch(3);
        await watch(63);
        await enabled(machine, health);
        await watch(64);

        // Then - only the third in a row is said
        expect(found).toStrictEqual([0, 0, 1, 0, 0]);
    });

    test.each([
        ['curl', health],
        ['nc', 'db.invalid:5432'],
    ])(
        'testAMissingProgramIsNamed: a machine without %s is said to miss it, never silent',
        async (program, given) => {
            // Given - a server that answers and does not have the program that asks its check
            const machine = newMachine('web', servers()).answer('', 0, 'true');
            await enabled(machine, given);
            const [job] = servers().jobs ?? [];
            const [check] = servers().checks ?? [];

            // When - it is listed, then watched three times
            const got = await listed(machine);
            for (const minute of [1, 2, 3]) {
                await job?.run(background(), machine, new Date(minute * 60_000));
            }

            // Then - the program is named in the list, and to install in the need
            expect([got, await check?.read(background(), machine)]).toStrictEqual([
                `{"servers":[${server(given, true, `no-${program}`)}]}\n`,
                [
                    {
                        repair: `install /usr/bin/${program} on web`,
                        says: `its check ${given} is not asked: /usr/bin/${program} is missing`,
                    },
                ],
            ]);
        },
    );

    test('testSilencesOfBeforeAStopAreNoNeed: three silent checks are no need while the server is stopped', async () => {
        // Given - a server whose check was silent three times
        const machine = web();
        await enabled(machine, 'db.invalid:5432');
        const [job] = servers().jobs ?? [];
        const [check] = servers().checks ?? [];
        for (const minute of [1, 2, 3]) {
            await job?.run(background(), machine, new Date(minute * 60_000));
        }
        const runs = await check?.read(background(), machine);

        // When - it stops
        machine.turning.stopped();
        const stopped = await check?.read(background(), machine);

        // Then - it is a need while it runs alone
        expect([runs?.length, stopped]).toStrictEqual([1, []]);
    });

    test('testAFileAloneKeepsNothingRunning: a server by its file is not kept until a person enables it', async () => {
        // Given - a machine whose file says it is a server
        const machine = web().follows('Machinefile', true);

        // When - it is listed, enabled, then listed again
        const before = await listed(machine);
        await enabled(machine, '');
        const after = await listed(machine);

        // Then - it is a server both times, and kept only once approved
        expect([before, after].map((one) => /"kept":"(?<kept>\w+)"/u.exec(one)?.[1])).toStrictEqual(
            ['unapproved', 'kept'],
        );
    });

    test('testADisableStopsServingAndKeepsTheCheck: a disable asks yes, then makes an ordinary machine that keeps its check', async () => {
        // Given - a server whose check answers
        const machine = web();
        await enabled(machine, health);

        // When - it is disabled with no word, then with yes, then again, then enabled again
        const [unasked, , needed] = await machine.command('servers', 'disable', '--on', 'web');
        const ran = machine.ran.length;
        const disabled = await machine.command('servers', 'disable', '--on', 'web', '--yes');
        const reads = machine.ran.slice(ran);
        const after = await listed(machine);
        const twice = await machine.command('servers', 'disable', '--on', 'web', '--yes');
        const again = await enabled(machine, '');

        // Then - each answers as a disable does, and the check comes back with the next enable
        expect([
            unasked === 0,
            needed.startsWith('confirmation.needed: '),
            disabled,
            reads,
            after,
            twice,
            again.includes(`"check":"${health}"`),
        ]).toStrictEqual([
            false,
            true,
            [0, `${server(health, true, 'answers', false)}\n`, ''],
            ['true', `curl -fsS -o /dev/null --max-time 5 -- ${health}`],
            none,
            [2, '', 'servers.not-a-server: web'],
            true,
        ]);
    });

    test('testTheFileTheMachineFollowsDecides: a file that says off refuses an enable, one that says on keeps a check, and a disable that takes the yes back and says the file still asks', async () => {
        // Given - a machine whose file says off, and one whose file says on
        const off = web().follows('Machinefile', false);
        const on = web().follows('Machinefile', true);

        // When - the first is enabled and listed, the second enabled then disabled
        const refusedOn = await off.command(
            'servers',
            'enable',
            '--on',
            'web',
            '--check',
            'db.invalid:5432',
            '--confirm',
            'web',
        );
        const offListed = await listed(off);
        const offKept = await off.history(background(), 'check');
        const kept = await enabled(on, 'db.invalid:5432');
        const [, disabled] = await on.command('servers', 'disable', '--on', 'web', '--yes');
        const words = [
            '"server":true',
            '"kept":"unapproved"',
            'Machinefile still says `servers: on`, which starts nothing until a person runs `spwn-next servers enable`',
        ];

        // Then - each refusal names the file, the refused enable keeps no check, and the file that says on keeps the check
        expect([
            refusedOn,
            offListed,
            offKept,
            words.filter((word) => !disabled.includes(word)),
            kept.includes('"server":true,"check":"db.invalid:5432"'),
        ]).toStrictEqual([
            [2, '', 'servers.declared: Machinefile: servers: off'],
            none,
            [],
            [],
            true,
        ]);
    });
});
