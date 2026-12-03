import { background, newMachine, systemOf } from '@spwn/core/engine/extensiontest';
import type { System } from '@spwn/core/engine/extensiontest';
import { settled, ubuntu } from '@spwn/test/double';

import { followsItsMac } from '../../../contract/awake.ts';
import { awake } from '../../../extension.ts';
import {
    batt,
    clock,
    desktop,
    ended,
    kept,
    laptop,
    on,
    refusal,
    term,
    watched,
} from '../__setup__/laptop.ts';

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

    test.each([
        ['a term past a day', desktop(), term('25h'), 'awake.out-of-bounds: 25h'],
        [
            'no battery to stay on',
            desktop(),
            term('4h', { battery: true }),
            'awake.no-battery: mac',
        ],
        ['unplugged', laptop(60, true), term('4h'), 'awake.unplugged: mac'],
        [
            'a battery at 20 %',
            laptop(20, true),
            term('4h', { battery: true }),
            'awake.battery-low: mac',
        ],
        [
            'no power manager of a Mac',
            systemOf(ubuntu),
            term('4h'),
            'awake.not-a-mac: mac: ubuntu-24.04 has no pmset: a step runs a program the system has',
        ],
    ] satisfies (readonly [string, System, ReturnType<typeof term>, string])[])(
        'testAKeepAwakeThatWouldNotHoldIsRefusedBeforeItStarts: %s is refused in its own words',
        async (_name, system, asked, want) => {
            // Given - a machine powered so
            const mac = on(system);

            // When - it is kept
            const refused = await refusal(kept().keep(background(), mac, asked));
            const left = ended();

            // Then - it is refused in its words, nothing held the Mac, and a program the system lacks was refused by it
            const lacking = want.startsWith('awake.not-a-mac: mac: ')
                ? `a proof ended with 0 bin(s) never closed and 1 refusal(s) it never read: ${want.slice('awake.not-a-mac: mac: '.length)}`
                : 'settled';
            expect([refused, mac.holds.length, left]).toStrictEqual([want, 0, lacking]);
        },
    );

    test('testAMachineWithNoPowerManagerFollowsItsMac: a machine with no `pmset` is no Mac, and follows its Mac', async () => {
        // Given - a machine that answers no command
        const machine = newMachine('box', awake());
        const a = kept();

        // When - it is read, and its line asked
        const shown = await refusal(a.show(background(), machine, {}));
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

    test('testAwakeShowAnswersThroughItsCommand: `awake show` answers the read of a Mac nothing holds', async () => {
        // Given - a desktop Mac
        const mac = newMachine('mac', awake()).on(desktop());

        // When - it is read through its command
        const told = await mac.command('awake', 'show', '--on', 'mac');

        // Then - it says no battery and nothing kept
        expect(told).toStrictEqual([
            0,
            '{"machine":"mac","battery":false,"percent":0,"on-battery":false,"kept":null}\n',
            '',
        ]);
    });
});
