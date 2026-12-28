import { background, newMachine } from '@spwn/core/engine/extensiontest';
import type { System } from '@spwn/core/engine/extensiontest';
import { systemOf } from '@spwn/core/engine/extensiontest/systems';
import { settled, ubuntu } from '@spwn/test/double';

import {
    answering,
    batt,
    clock,
    kept,
    letGo,
    refusedWith,
    term,
    watched,
} from '../../../__tests__/awake/awake.ts';
import { desktop, ended, laptop, on } from '../../../__tests__/awake/laptop.ts';
import { followsItsMac } from '../../../contract/awake.ts';
import { awake } from '../../../extension.ts';
import { Awake } from '../../../internal/application/awake.ts';

// value: a keep-awake the Mac's power would end, the words it is refused in, and the refusal the emulated system
// left, when it ran a program it lacks.
type Unheld = {
    readonly asked: ReturnType<typeof term>;
    readonly left: string;
    readonly name: string;
    readonly system: System;
    readonly want: string;
};

const lacking = 'ubuntu-24.04 has no pmset: a step runs a program the system has';

const unheld: readonly Unheld[] = [
    {
        asked: term('25h'),
        left: 'settled',
        name: 'a term past a day',
        system: desktop(),
        want: 'awake.out-of-bounds: 25h',
    },
    {
        asked: term('4h', { battery: true }),
        left: 'settled',
        name: 'no battery to stay on',
        system: desktop(),
        want: 'awake.no-battery: mac',
    },
    {
        asked: term('4h'),
        left: 'settled',
        name: 'unplugged',
        system: laptop(60, true),
        want: 'awake.unplugged: mac',
    },
    {
        asked: term('4h', { battery: true }),
        left: 'settled',
        name: 'a battery at 20 %',
        system: laptop(20, true),
        want: 'awake.battery-low: mac',
    },
    {
        asked: term('4h'),
        left: `a proof ended with 0 bin(s) never closed and 1 refusal(s) it never read: ${lacking}`,
        name: 'no power manager of a Mac',
        system: systemOf(ubuntu),
        want: `awake.not-a-mac: mac: ${lacking}`,
    },
];

describe('keep', () => {
    afterEach(settled);

    test('testAKeepAwakeHoldsTheMacForItsTermAndSaysWhatIsLeft: the Mac is held by `caffeinate`, and what is left read from its clock', async () => {
        // Given - a laptop on its adapter
        const a = kept();
        const mac = on(laptop(85, false));

        // When - it is kept for 4 hours, then read 48 minutes later, and at its term
        const shown = await a.keep(background(), mac, term('4h'));
        const ran = [...mac.ran];
        const later = on(laptop(85, false, 48));
        const left = await a.show(background(), later, {});
        const brief = await a.brief(background(), later);
        const gone = await a.show(background(), on(laptop(85, false, 240)), {});

        // Then - it is held for its whole term, what is left falls with the clock, and nothing holds at the term
        expect(shown).toStrictEqual({
            battery: true,
            kept: { battery: false, for: 14_400, left: 14_400, lid: false },
            machine: 'mac',
            'on-battery': false,
            percent: 85,
        });
        expect(ran).toStrictEqual([batt, clock, 'caffeinate -i -t 14400']);
        expect([left.at, gone.at]).toStrictEqual([
            '1970-01-01T00:00:00.000Z',
            '1970-01-01T00:00:00.000Z',
        ]);
        expect([left.kept?.left, brief, gone.kept]).toStrictEqual([
            11_520,
            'Awake · 3 h 12 min left',
            null,
        ]);
    });

    test('testAKeepAwakeWatchesTheEngineOnTheMacItRunsOn: the hold watches the engine on the Mac it runs on', async () => {
        // Given - the Mac the engine runs on as the process 4242
        const mac = watched(newMachine('mac', awake()).on(laptop(85, false)).hosting(4242));

        // When - it is kept for 4 hours
        await kept().keep(background(), mac, term('4h'));

        // Then - `caffeinate` watches the engine's process
        expect(mac.ran).toStrictEqual([batt, clock, 'caffeinate -i -w 4242 -t 14400']);
    });

    test('testANewKeepAwakeLetsTheOneThatHeldGo: a second keep-awake lets the first hold go before it holds, and off ends the second', async () => {
        // Given - a laptop on its adapter, kept for 4 hours
        const a = kept();
        const mac = on(laptop(85, false));
        await a.keep(background(), mac, term('4h'));

        // When - it is kept for 1 hour, then let go
        await a.keep(background(), mac, term('1h'));
        const first = letGo(mac.holds[0]);
        await a.off(background(), mac, {});

        // Then - the first hold was let go by the second keep-awake, and the second by off
        expect([mac.holds.length, first, letGo(mac.holds[1])]).toStrictEqual([2, true, true]);
    });

    test.each(unheld.map((one) => [one.name, one] as const))(
        'testAKeepAwakeThatWouldNotHoldIsRefusedBeforeItStarts: %s is refused in its own words',
        async (_name, { asked, left, system, want }) => {
            // Given - a machine powered so
            const mac = on(system);

            // When - it is kept
            const refused = await kept()
                .keep(background(), mac, asked)
                .then(answering)
                .catch(refusedWith);
            const end = ended();

            // Then - it is refused in its words, nothing held the Mac, and a program the system lacks was refused by it
            expect([refused, mac.holds.length, end]).toStrictEqual([want, 0, left]);
        },
    );

    test('testAMachineWithNoPowerManagerFollowsItsMac: a machine with no `pmset` is no Mac, and follows its Mac', async () => {
        // Given - a machine that answers no command
        const machine = newMachine('box', awake());
        const a = kept();

        // When - it is read, and its line asked
        const shown = await a.show(background(), machine, {}).then(answering).catch(refusedWith);
        const line = await a.brief(background(), machine);

        // Then - it is no Mac, and its line says it follows its Mac
        expect([shown, line]).toStrictEqual(['awake.not-a-mac: box', 'Follows its Mac']);
    });

    test('testAwakeIsRefusedInAGuestOfAMac: a guest follows its Mac, and nothing runs in it', async () => {
        // Given - the words of a keep, an off and a show
        const asked = [
            ['awake', 'keep', '--on', 'mac-1', '4h'],
            ['awake', 'off', '--on', 'mac-1'],
            ['awake', 'show', '--on', 'mac-1'],
        ];

        // When - each is asked of a guest running macOS, then its line asked
        const told: unknown[] = [];
        for (const words of asked) {
            const guest = newMachine('mac-1', awake()).on(laptop(85, false)).hosted();
            const answered = await guest.command(...words);
            told.push([...answered, guest.ran.length]);
        }
        const guest = newMachine('mac-1', awake()).on(laptop(85, false)).hosted();
        const line = await kept().brief(background(), guest);

        // Then - each is refused before anything runs, naming This Mac to keep awake instead
        expect(told).toStrictEqual(asked.map(() => [2, '', 'awake.follows-its-mac: mac-1', 0]));
        expect([followsItsMac.repair.includes('awake keep "This Mac"'), line]).toStrictEqual([
            true,
            'Follows its Mac',
        ]);
    });

    test('testAKeepAwakeUntilAnHourOnBatteryAnswersThroughItsCommand: `until 18:00` is the words of the term, `--battery` a switch', async () => {
        // Given - a laptop on its adapter, its clock at 14:02 UTC
        const mac = newMachine('mac', awake()).on(laptop(85, false));

        // When - it is kept until 18:00 on battery, through its command
        const told = await mac.command(
            'awake',
            'keep',
            '--on',
            'mac',
            'until',
            '18:00',
            '--battery',
        );

        // Then - it is kept until that hour of its day, read in its time zone
        expect(told).toStrictEqual([
            0,
            '{"machine":"mac","battery":true,"percent":85,"on-battery":false,"kept":{"for":14280,"left":14280,"battery":true,"lid":false}}\n',
            '',
        ]);
        expect(mac.ran).toContain('date +%z');
    });

    test('a reading is dated before the Mac is asked anything', async () => {
        // Given - a laptop, and an engine's clock that says how much of it was read when it was asked
        const mac = newMachine('mac', awake()).on(laptop(85, false));
        const read: number[] = [];
        const dated = {
            ...watched(mac),
            now: () => {
                read.push(mac.ran.length);
                return mac.now();
            },
        };

        // When - it is shown
        await new Awake().show(background(), dated, {});

        // Then - the moment was taken once, before its battery and its clock
        expect(read).toStrictEqual([0]);
        expect(mac.ran.length).toBeGreaterThan(0);
    });

    test('testAwakeShowAnswersThroughItsCommand: `awake show` answers the read of a Mac nothing holds', async () => {
        // Given - a desktop Mac
        const mac = newMachine('mac', awake()).on(desktop());

        // When - it is read through its command
        const told = await mac.command('awake', 'show', '--on', 'mac');

        // Then - it says no battery and nothing kept
        expect(told).toStrictEqual([
            0,
            '{"machine":"mac","battery":false,"percent":0,"on-battery":false,"kept":null,"at":"1970-01-01T00:00:00.000Z"}\n',
            '',
        ]);
    });
});
