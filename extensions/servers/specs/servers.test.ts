import { servers } from '@spwn/extensions/servers';
import {
    conformances,
    defineSystem,
    newMachine,
    settled,
    systemOf,
    ubuntu,
} from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';

const none = '{"servers":[]}\n';
const health = 'http://127.0.0.1:50080/health';

// value: an Ubuntu machine that answers, on whose loopback a process answers 200 at port 50080, so a check of that URL
// answers healthy; a check of a host of `.invalid` resolves to nothing, so it is silent.
function web(): Machine {
    return newMachine('web', servers()).on(
        systemOf(
            defineSystem({
                ...ubuntu,
                ground: {
                    ...ubuntu.ground,
                    listening: [{ address: '127.0.0.1', http: 200, port: 50_080 }],
                },
            }),
        ),
    );
}

async function enabled(machine: Machine, check: string): Promise<string> {
    const [, answered] = await machine.command(
        'servers',
        'enable',
        '--on',
        'web',
        ...(check === '' ? [] : ['--check', check]),
        '--confirm',
        'web',
    );
    return answered;
}

async function listed(machine: Machine): Promise<string> {
    const [, answered] = await machine.command('servers', 'list', '--on', 'web');
    return answered;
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
        expect(got).toStrictEqual([0, none, '']);
        expect(machine.ran).toStrictEqual([]);
    });

    test("testAnEnableAsksTheMachinesNameTyped: an enable asked without the machine's name, with yes or with another name, changes nothing", async () => {
        // Given - a machine never enabled
        const machine = web();

        // When - it is enabled with no word, with `--yes`, and with another name
        const cases = [
            [['servers', 'enable', '--on', 'web'], 'confirmation.name-needed: the machine becomes a server'],
            [['servers', 'enable', '--on', 'web', '--yes'], 'command.bad-usage'],
            [['servers', 'enable', '--on', 'web', '--confirm', 'db'], 'confirmation.mismatch: db'],
        ] as const;
        const asked = [];
        for (const [args, prefix] of cases) {
            const [exit, , refused] = await machine.command(...args);
            asked.push([exit === 0, refused.startsWith(prefix), refused]);
        }

        // Then - each is refused as its word says, and the machine is still no server
        expect(asked.map(([done, said]) => [done, said])).toStrictEqual(cases.map(() => [false, true]));
        expect(await listed(machine)).toBe(none);
    });

    test('testAnEnabledServerIsListedWithItsHealth: an enable confirmed by the name makes a server, keeps its check, and says whether both answer', async () => {
        // Given - a machine whose loopback answers its check
        const machine = web();
        const server = `{"machine":"web","server":true,"check":"${health}","up":true,"health":"answers"}`;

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

        // Then - it is a server whose check answers, and the list says so
        expect(got).toStrictEqual([0, `${server}\n`, '']);
        expect(await listed(machine)).toBe(`{"servers":[${server}]}\n`);
    });

    test('testACheckGivenAgainReplacesTheOneKept: a check given again replaces the one kept, one that is silent is said, and an enable with none keeps it', async () => {
        // Given - a server whose check answers
        const machine = web();
        await enabled(machine, health);

        // When - it is given a check that is silent, then enabled with no check
        const replaced = await enabled(machine, 'db.invalid:5432');
        const again = await enabled(machine, '');

        // Then - the new check is kept and said silent, kept again with none given, and nothing but reads ran
        expect(replaced).toBe(
            '{"machine":"web","server":true,"check":"db.invalid:5432","up":true,"health":"silent"}\n',
        );
        expect(again).toContain('"check":"db.invalid:5432"');
        expect(
            machine.ran.filter(
                (ran) => !ran.startsWith('true') && !ran.startsWith('curl ') && !ran.startsWith('nc '),
            ),
        ).toStrictEqual([]);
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

        // Then - it is refused, still no server, and nothing ran
        expect(got).toStrictEqual([2, '', 'servers.bad-check: -e:80']);
        expect(await listed(machine)).toBe(none);
        expect(machine.ran).toStrictEqual([]);
    });

    test('testAServerThatDoesNotAnswerIsUnreached: a server whose machine does not answer is listed unreached, its check not asked', async () => {
        // Given - a server whose machine then stops answering
        const machine = web();
        await enabled(machine, health);
        machine.unplug();

        // When - its servers are listed
        const got = await listed(machine);

        // Then - it is listed, unreached
        expect(got).toBe(
            `{"servers":[{"machine":"web","server":true,"check":"${health}","up":false,"health":"unreached"}]}\n`,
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

        // Then - the first is refused, the second makes it no server and runs its reads alone, the third is refused, and
        // the check came back with the next enable
        expect([unasked === 0, needed.startsWith('confirmation.needed: ')]).toStrictEqual([false, true]);
        expect(disabled).toStrictEqual([
            0,
            `{"machine":"web","server":false,"check":"${health}","up":true,"health":"answers"}\n`,
            '',
        ]);
        expect(reads).toStrictEqual([
            'true',
            `curl -fsS -o /dev/null --max-time 5 -- ${health}`,
        ]);
        expect(after).toBe(none);
        expect(twice).toStrictEqual([2, '', 'servers.not-a-server: web']);
        expect(again).toContain(`"check":"${health}"`);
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
        expect(refusedOn).toStrictEqual([2, '', 'servers.declared: Machinefile: servers: off']);
        expect(offListed).toBe(none);
        expect(refusedOff).toStrictEqual([2, '', 'servers.declared: Machinefile: servers: on']);
        expect(kept).toContain('"server":true,"check":"db.invalid:5432"');
    });
});
