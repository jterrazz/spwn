import { background, conformances, newMachine, systemOf } from '@spwn/core/engine/extensiontest';
import type { Context } from '@spwn/core/extension';
import { ubuntu } from '@spwn/test/double';

import { followsItsMac } from '../../contract/awake.ts';
import { awake } from '../../extension.ts';
import { Awake, ends, holdLid, lid } from '../../internal/application/awake.ts';
import {
    batt,
    clock,
    desktop,
    laptop,
    moment,
    on,
    refusing,
    watched,
} from '../__setup__/laptop.ts';

// value: the use cases with each hold run in the call that asked it, so a proof reads them in order.
function kept(): Awake {
    const a = new Awake();
    a.start = async (hold) => {
        await hold();
    };
    return a;
}

async function said(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
        return 'answered';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

function at(minutes: number): Date {
    return new Date(moment.getTime() + minutes * 60_000);
}

function letGo(context: Context | undefined): boolean {
    return context?.signal.aborted === true;
}

const hold = ['asked: pmset -a disablesleep 1', 'root: pmset -a disablesleep 1', 'ended'];
const free = ['asked: pmset -a disablesleep 0', 'root: pmset -a disablesleep 0', 'ended'];

describe('awake', () => {
    test('testTheExtensionConformsToTheAPI: every concept of the API the extension gives holds', async () => {
        // Given - the extension
        const e = awake();

        // When - each concept of the API is judged
        const refused: string[] = [];
        for (const [name, refusals] of conformances(e)) {
            refused.push(...(await refusals()).map((one) => `${name}: ${one}`));
        }

        // Then - none refuses it
        expect(refused).toStrictEqual([]);
    });

    test('testAKeepAwakeHoldsTheMacForItsTermAndSaysWhatIsLeft: the Mac is held by `caffeinate`, and what is left read from its clock', async () => {
        // Given - a laptop on its adapter
        const a = kept();
        const mac = on(laptop(85, false));

        // When - it is kept for 4 hours, then read 48 minutes later, and at its term
        const shown = await a.keep(background(), mac, { battery: '', for: '4h', lid: '' });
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
        expect(left.kept?.left).toBe(11_520);
        expect(brief).toBe('Awake · 3 h 12 min left');
        expect(gone.kept ?? null).toBeNull();
    });

    test('testAKeepAwakeWatchesTheEngineOnTheMacItRunsOn: the hold watches the engine on the Mac it runs on', async () => {
        // Given - the Mac the engine runs on as the process 4242
        const mac = watched(newMachine('mac', awake()).on(laptop(85, false)).hosting(4242));

        // When - it is kept for 4 hours
        await kept().keep(background(), mac, { battery: '', for: '4h', lid: '' });

        // Then - `caffeinate` watches the engine's process
        expect(mac.ran).toStrictEqual([batt, clock, 'caffeinate -i -w 4242 -t 14400']);
    });

    test.each([
        ['a term past a day', 'desktop', 0, false, { battery: '', for: '25h', lid: '' }, 'awake.out-of-bounds: 25h'],
        ['no battery to stay on', 'desktop', 0, false, { battery: 'true', for: '4h', lid: '' }, 'awake.no-battery: mac'],
        ['unplugged', 'laptop', 60, true, { battery: '', for: '4h', lid: '' }, 'awake.unplugged: mac'],
        ['a battery at 20 %', 'laptop', 20, true, { battery: 'true', for: '4h', lid: '' }, 'awake.battery-low: mac'],
        [
            'no power manager of a Mac',
            'ubuntu',
            0,
            false,
            { battery: '', for: '4h', lid: '' },
            'awake.not-a-mac: mac: ubuntu-24.04 has no pmset: a step runs a program the system has',
        ],
    ] as const)(
        'testAKeepAwakeThatWouldNotHoldIsRefusedBeforeItStarts: %s is refused in its own words',
        async (_name, system, percent, unplugged, input, want) => {
            // Given - a machine powered so
            const systems = { desktop: desktop(), laptop: laptop(percent, unplugged), ubuntu: systemOf(ubuntu) };
            const mac = on(systems[system]);

            // When - it is kept
            const refused = await said(kept().keep(background(), mac, input));

            // Then - it is refused in its words, and nothing held the Mac
            expect([refused, mac.holds.length]).toStrictEqual([want, 0]);
        },
    );

    test('testAMachineWithNoPowerManagerFollowsItsMac: a machine with no `pmset` is no Mac, and follows its Mac', async () => {
        // Given - a machine that answers no command
        const machine = newMachine('box', awake());
        const a = kept();

        // When - it is read, and its line asked
        const shown = await said(a.show(background(), machine, {}));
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
            told.push([...(await guest.command(...words)), guest.ran.length]);
        }
        const guest = newMachine('mac-1', awake()).on(laptop(85, false)).hosted();
        const line = await kept().brief(background(), guest);

        // Then - each is refused before anything runs, naming This Mac to keep awake instead
        expect(told).toStrictEqual(asked.map(() => [2, '', 'awake.follows-its-mac: mac-1', 0]));
        expect(followsItsMac.repair).toContain('awake keep "This Mac"');
        expect(line).toBe('Follows its Mac');
    });

    test('testOffLetsTheMacGoAndIsRefusedWhenNothingHolds: off ends the keep-awake, and is refused when none holds', async () => {
        // Given - a laptop nothing holds
        const a = kept();
        const mac = on(laptop(85, false));

        // When - it is turned off, kept for 30 minutes, and turned off again
        const none = await said(a.off(background(), mac, {}));
        await a.keep(background(), mac, { battery: '', for: '30m', lid: '' });
        const shown = await a.off(background(), mac, {});

        // Then - the first is refused, the second lets the hold go
        expect(none).toBe('awake.not-kept: mac');
        expect(shown.kept ?? null).toBeNull();
        expect([mac.holds.length, letGo(mac.holds[0])]).toStrictEqual([1, true]);
    });

    test('testAnEngineThatShutsDownLetsTheMacGo: the hold ends with the context of the call that asked it', async () => {
        // Given - an engine whose context ends as it shuts down
        const shutdown = new AbortController();
        const context: Context = { signal: shutdown.signal, values: background().values };
        const mac = on(laptop(85, false));
        await kept().keep(context, mac, { battery: '', for: '4h', lid: '' });

        // When - it shuts down
        shutdown.abort();

        // Then - the hold is let go
        expect([mac.holds.length, letGo(mac.holds[0])]).toStrictEqual([1, true]);
    });

    test('testTheGuardEndsWhatThePowerNoLongerLetsHold: an unplugged keep-awake ends and its reason is kept; one at its term is forgotten', async () => {
        // Given - a laptop nothing holds, and one kept for 4 hours
        const a = kept();
        const idle = on(laptop(85, false));
        await a.guard(background(), idle, moment);
        const mac = on(laptop(85, false));
        await a.keep(background(), mac, { battery: '', for: '4h', lid: '' });
        const unplugged = on(laptop(70, true, 1));

        // When - the guard beats once it is unplugged, then after a keep that stays on battery, then at its term
        await a.guard(background(), unplugged, at(1));
        const ended = await unplugged.history(background(), ends);
        const first = letGo(mac.holds[0]);
        await a.keep(background(), mac, { battery: 'true', for: '1h', lid: '' });
        await a.guard(background(), unplugged, at(1));
        const stays = (await a.show(background(), mac, {})).kept !== undefined;
        const late = on(laptop(85, false, 60));
        await a.guard(background(), late, at(60));

        // Then - nothing was asked of the idle Mac, the unplugged one ended and said why, and the term was said
        expect(idle.ran).toStrictEqual([]);
        expect(ended).toStrictEqual(['{"why":"unplugged"}']);
        expect([first, stays]).toStrictEqual([true, true]);
        expect(await late.history(background(), ends)).toStrictEqual(['{"why":"term"}']);
    });

    test('testAKeepAwakeUntilAnHourOnBatteryAnswersThroughItsCommand: `until 18:00` is the words of the term, `--battery` a switch', async () => {
        // Given - a laptop on its adapter, its clock at 14:02 UTC
        const mac = newMachine('mac', awake()).on(laptop(85, false));

        // When - it is kept until 18:00 on battery, through its command
        const told = await mac.command('awake', 'keep', '--on', 'mac', 'until', '18:00', '--battery');

        // Then - it is kept until that hour of its day, read in its time zone
        expect(told).toStrictEqual([
            0,
            '{"machine":"mac","battery":true,"percent":85,"on-battery":false,"kept":{"for":14280,"left":14280,"battery":true,"lid":false}}\n',
            '',
        ]);
        expect(mac.ran).toContain('date +%z');
    });

    test('testALidHeldClosedIsRefusedByThePortOfRootOfAHostThatCannotAsk: `--lid` is refused by the port, and what held still holds', async () => {
        // Given - a laptop whose host's port of root has no face to ask through
        const mac = newMachine('mac', awake()).on(laptop(85, false));
        const a = kept();
        const held = on(laptop(85, false));
        await a.keep(background(), held, { battery: '', for: '1h', lid: '' });

        // When - it is kept with its lid closed, through its command, and the held one too
        const [exit, answered, refused] = await mac.command('awake', 'keep', '--on', 'mac', '4h', '--lid');
        const again = await said(a.keep(background(), held, { battery: '', for: '4h', lid: 'true' }));
        const shown = await a.show(background(), held, {});

        // Then - the port refuses, naming the step and its command, nothing held the Mac, and the earlier keep holds
        expect([exit, answered]).toStrictEqual([2, '']);
        expect(refused).toStartWith(
            'awake.lid-refused: mac: system.root-refused: Spwn asks the rights of an administrator for this plan alone, to run keep the Mac awake with its lid closed (pmset -a disablesleep 1)',
        );
        expect(refused).not.toContain('disablesleep 0');
        expect(mac.ran.some((ran) => ran.startsWith('caffeinate'))).toBe(false);
        expect(again).toStartWith('awake.lid-refused: mac: system.root-refused: ');
        expect([shown.kept?.for, letGo(held.holds[0])]).toStrictEqual([3600, false]);
    });

    test('testALidHeldClosedAndLetSleepAgainAreTwoPlansEachAskedOnItsOwn: the lid is held by one plan and let sleep by another', async () => {
        // Given - a laptop whose port of root gives its rights
        const a = kept();
        const mac = watched(newMachine('mac', awake()).on(laptop(85, false)).admitting(0));

        // When - it is kept with its lid closed, then turned off
        const shown = await a.keep(background(), mac, { battery: '', for: '4h', lid: 'true' });
        await a.off(background(), mac, {});

        // Then - the lid was held by its plan, the Mac by `caffeinate`, then the lid let sleep by its own plan
        expect(shown.kept?.lid).toBe(true);
        expect(mac.ran).toStrictEqual([
            batt,
            clock,
            ...hold,
            'caffeinate -i -t 14400',
            ...free,
            batt,
            clock,
        ]);
    });

    test('testALidTheMacDoesNotLetBeHeldGivesTheRightsBack: a lid not held fails in its words, and is let sleep again', async () => {
        // Given - a laptop whose port of root answers every command exit 1
        const a = kept();
        const mac = watched(newMachine('mac', awake()).on(laptop(85, false)).admitting(1));

        // When - it is kept with its lid closed
        const refused = await said(a.keep(background(), mac, { battery: '', for: '4h', lid: 'true' }));

        // Then - it fails, the rights are given back, the lid is let sleep again, and nothing holds the Mac
        expect(refused).toBe('awake.lid-not-held: mac: `pmset -a disablesleep 1` answered exit 1');
        expect(mac.ran).toStrictEqual([batt, clock, ...hold, ...free]);
    });

    test('testASecondLidHeldClosedLetsTheFirstGoBeforeItAsks: the first lid sleeps again before the second is asked', async () => {
        // Given - a laptop whose holds last until let go, and whose port of root gives its rights
        let started = (): void => undefined;
        const mac = watched(newMachine('mac', awake()).on(laptop(85, false)).admitting(0), {
            lasting: true,
            started: () => {
                started();
            },
        });
        const a = new Awake();

        // When - it is kept with its lid closed twice, then the engine ends
        for (const term of ['4h', '1h']) {
            const holding = new Promise<void>((begun) => {
                started = begun;
            });
            await a.keep(background(), mac, { battery: '', for: term, lid: 'true' });
            await holding;
        }
        await a.ends(background());
        const record = await mac.history(background(), lid);

        // Then - each lid was let sleep before the next was asked, and the record says it is free
        expect(mac.ran).toStrictEqual([
            batt,
            clock,
            ...hold,
            'caffeinate -i -t 14400',
            batt,
            clock,
            ...free,
            ...hold,
            'caffeinate -i -t 3600',
            ...free,
        ]);
        expect(record.at(-1)).toBe('{"held":false}');
    });

    test('testARefusedSecondLidSaysTheFirstWasLetGo: a second lid refused leaves nothing held, and says the first was let go', async () => {
        // Given - a laptop whose holds last until let go, whose port refuses the lid once told to
        let refuses = false;
        let started = (): void => undefined;
        const mac = refusing(
            watched(newMachine('mac', awake()).on(laptop(85, false)).admitting(0), {
                lasting: true,
                started: () => {
                    started();
                },
            }),
            () => refuses,
            holdLid,
        );
        const a = new Awake();
        const holding = new Promise<void>((begun) => {
            started = begun;
        });
        await a.keep(background(), mac, { battery: '', for: '4h', lid: 'true' });
        await holding;

        // When - the port refuses, and the lid is asked again
        refuses = true;
        const refused = await said(a.keep(background(), mac, { battery: '', for: '1h', lid: 'true' }));
        const last = mac.ran.slice(-3);
        const shown = await a.show(background(), mac, {});
        const record = await mac.history(background(), lid);

        // Then - the refusal says the first was let go, its lid slept again, nothing holds, and the record says free
        expect(refused).toBe(
            'awake.lid-refused: mac: the keep-awake that held the lid was let go first: the owner did not give the rights',
        );
        expect(last).toStrictEqual(free);
        expect(shown.kept ?? null).toBeNull();
        expect(record.at(-1)).toBe('{"held":false}');
    });

    test('testALidLeftHeldByAKilledEngineSleepsAgainAsTheNextOneOpens: the next engine lets the lid sleep once, and clears the record', async () => {
        // Given - an engine killed while its keep-awake held the lid
        const mac = on(laptop(85, false));
        mac.held.admitting(0);
        const killed = new Awake();
        killed.start = () => undefined;
        await killed.keep(background(), mac, { battery: '', for: '4h', lid: 'true' });
        const before = await mac.history(background(), lid);
        mac.ran.splice(0);

        // When - the next engine opens, twice
        const again = kept();
        await again.opens(background(), mac);
        const first = [...mac.ran];
        mac.ran.splice(0);
        await again.opens(background(), mac);

        // Then - the record said held, the first opening let the lid sleep, and the second asked nothing
        expect(before).toStrictEqual(['{"held":true}']);
        expect(first).toStrictEqual(free);
        expect(mac.ran).toStrictEqual([]);
    });

    test('testAnEngineThatEndsWaitsForTheLidToSleepAgain: the engine that ends lets the lid sleep before it returns', async () => {
        // Given - a laptop whose holds last until let go, kept with its lid closed
        const mac = watched(newMachine('mac', awake()).on(laptop(85, false)).admitting(0), {
            lasting: true,
        });
        const a = new Awake();
        await a.keep(background(), mac, { battery: '', for: '4h', lid: 'true' });

        // When - the engine ends
        await a.ends(background());

        // Then - the lid slept again and the rights were given back before it returned, and the record is cleared
        expect(mac.ran.slice(-2)).toStrictEqual(['root: pmset -a disablesleep 0', 'ended']);
        expect(await mac.history(background(), lid)).toStrictEqual(['{"held":false}']);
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

    test.each([
        [
            '{"machine":"This Mac","battery":true,"percent":85,"on-battery":false,"kept":{"for":14400,"left":11520,"battery":false}}',
            '{"actions":[{"kind":"call","asks":{"kind":"none"},"call":"awake.off","label":"End now","target":"This Mac","weight":"danger"}],"blocks":[{"kind":"split","main":[{"kind":"form","aside":{"kind":"badge","text":"Awake · 3 h 12 min left","tone":"ok"},"rows":[{"control":{"kind":"choice","options":[{"action":{"kind":"call","asks":{"kind":"none"},"call":"awake.off","label":"Off","target":"This Mac","weight":"plain"},"picked":false},{"action":{"kind":"call","arguments":{"for":"30m"},"asks":{"kind":"none"},"call":"awake.keep","label":"30 min","target":"This Mac","weight":"plain"},"picked":false},{"action":{"kind":"call","arguments":{"for":"1h"},"asks":{"kind":"none"},"call":"awake.keep","label":"1 h","target":"This Mac","weight":"plain"},"picked":false},{"action":{"kind":"call","arguments":{"for":"4h"},"asks":{"kind":"none"},"call":"awake.keep","label":"4 h","target":"This Mac","weight":"plain"},"picked":true},{"action":{"kind":"call","arguments":{"for":"24h"},"asks":{"kind":"none"},"call":"awake.keep","label":"24 h","target":"This Mac","weight":"plain"},"picked":false}]},"detail":"From 1 minute to 24 hours, then it ends by itself","label":"Keep awake"},{"control":{"kind":"switch","on":false,"press":{"kind":"call","arguments":{"battery":"true","for":"4h"},"asks":{"kind":"none"},"call":"awake.keep","label":"Also on battery","target":"This Mac","weight":"plain"}},"detail":"Otherwise unplugging ends it","label":"Also on battery"}],"title":"This Mac"}],"side":[{"kind":"facts","facts":[{"label":"Kept for","value":{"kind":"text","quiet":true,"text":"4 h"}},{"label":"Ends","value":{"kind":"text","quiet":true,"text":"in 3 h 12 min"}},{"label":"Lid closed","value":{"kind":"text","quiet":true,"text":"ends it"}},{"label":"Unplugged","value":{"kind":"text","quiet":true,"text":"ends it"}}],"title":"Now on This Mac"}]}],"says":"Keeps a Mac from sleeping while Spwn is open. A machine follows its Mac."}',
        ],
        [
            '{"machine":"Mac mini","battery":false,"percent":0,"on-battery":false,"kept":null}',
            '{"blocks":[{"kind":"split","main":[{"kind":"form","aside":{"kind":"badge","text":"Sleeps normally","tone":"plain"},"rows":[{"control":{"kind":"choice","options":[{"action":{"kind":"call","asks":{"kind":"none"},"call":"awake.off","label":"Off","target":"Mac mini","weight":"plain"},"picked":true},{"action":{"kind":"call","arguments":{"for":"30m"},"asks":{"kind":"none"},"call":"awake.keep","label":"30 min","target":"Mac mini","weight":"plain"},"picked":false},{"action":{"kind":"call","arguments":{"for":"1h"},"asks":{"kind":"none"},"call":"awake.keep","label":"1 h","target":"Mac mini","weight":"plain"},"picked":false},{"action":{"kind":"call","arguments":{"for":"4h"},"asks":{"kind":"none"},"call":"awake.keep","label":"4 h","target":"Mac mini","weight":"plain"},"picked":false},{"action":{"kind":"call","arguments":{"for":"24h"},"asks":{"kind":"none"},"call":"awake.keep","label":"24 h","target":"Mac mini","weight":"plain"},"picked":false}]},"detail":"Mac mini has no battery: it is kept on its power adapter alone","label":"Keep awake"}],"title":"Mac mini"}],"side":[]}],"says":"Keeps a Mac from sleeping while Spwn is open. A machine follows its Mac."}',
        ],
    ])("testThePageIsTheDesktopsAwakePage: the Awake page of %s is the desktop's", (answer, want) => {
        // Given - the answer of a read
        const blocks = awake().pages?.[0]?.blocks;

        // When - the page is drawn
        const drawn = blocks === undefined ? '' : JSON.stringify(blocks(answer));

        // Then - it is the desktop's Awake page, byte for byte
        expect(drawn).toBe(want);
    });
});
