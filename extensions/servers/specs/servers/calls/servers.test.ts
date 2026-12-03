import {
    conformances,
    defineSystem,
    newMachine,
    settled,
    systemOf,
    ubuntu,
} from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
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
    return `{"machine":"web","server":${String(on)},"check":"${check}","up":${String(up)},"health":"${said}"}`;
}

describe('servers', () => {
    afterEach(settled);

    test('testTheExtensionConformsToTheAPI: servers conforms to every concept of the API', async () => {
        // Given - the extension, and each concept of the API
        const concepts = conformances(servers());

        // When - each concept is run on it
        const refused: Record<string, readonly string[]> = {};
        for (const [name, refusals] of concepts) {
            const said = await refusals();
            if (said.length > 0) {
                refused[name] = said;
            }
        }

        // Then - none says anything against it
        expect(refused).toStrictEqual({});
    });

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
                'confirmation.name-needed: the machine becomes a server',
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

    test('testACheckGivenAgainReplacesTheOneKept: a check given again replaces the one kept, one that is silent is said, and an enable with none keeps it', async () => {
        // Given - a server whose check answers
        const machine = web();
        await enabled(machine, health);

        // When - it is given a check that is silent, then enabled with no check
        const replaced = await enabled(machine, 'db.invalid:5432');
        const again = await enabled(machine, '');

        // Then - the new check is kept and said silent, kept again with none given, and nothing but reads ran
        const reads = ['true', 'curl ', 'nc '];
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
            [2, '', 'servers.bad-check: -e:80'],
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

    test('testTheFileTheMachineFollowsDecides: a file that says off refuses an enable, one that says on refuses a disable and keeps a check', async () => {
        // Given - a machine whose file says off, and one whose file says on
        const off = web().follows('Machinefile', false);
        const on = web().follows('Machinefile', true);

        // When - the first is enabled and listed, the second disabled and enabled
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
        const refusedOff = await on.command('servers', 'disable', '--on', 'web', '--yes');
        const kept = await enabled(on, 'db.invalid:5432');

        // Then - each refusal names the file, and the file that says on keeps the check
        expect([
            refusedOn,
            offListed,
            refusedOff,
            kept.includes('"server":true,"check":"db.invalid:5432"'),
        ]).toStrictEqual([
            [2, '', 'servers.declared: Machinefile: servers: off'],
            none,
            [2, '', 'servers.declared: Machinefile: servers: on'],
            true,
        ]);
    });
});
