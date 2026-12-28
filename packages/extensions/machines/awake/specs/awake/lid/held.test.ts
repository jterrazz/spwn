import { background, newMachine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';

import {
    answering,
    batt,
    clock,
    freeingLid,
    holdingLid,
    kept,
    letGo,
    refusedWith,
    term,
    watched,
} from '../../../__tests__/awake/awake.ts';
import { laptop, on } from '../../../__tests__/awake/laptop.ts';
import { awake } from '../../../extension.ts';

describe('held', () => {
    afterEach(settled);

    test('testALidHeldClosedIsRefusedByThePortOfRootOfAHostThatCannotAsk: `--lid` is refused by the port, and what held still holds', async () => {
        // Given - a laptop whose host's port of root has no face to ask through, and one kept for an hour
        const mac = newMachine('mac', awake()).on(laptop(85, false));
        const a = kept();
        const held = on(laptop(85, false));
        await a.keep(background(), held, term('1h'));

        // When - it is kept with its lid closed, through its command, and the held one too
        const [exit, answered, refused] = await mac.command(
            'awake',
            'keep',
            '--on',
            'mac',
            '4h',
            '--lid',
        );
        const again = await a
            .keep(background(), held, term('4h', { lid: true }))
            .then(answering)
            .catch(refusedWith);
        const shown = await a.show(background(), held, {});

        // Then - the port refuses, naming the step and its command, nothing held the Mac, and the earlier keep holds
        expect([exit, answered, refused.includes('disablesleep 0')]).toStrictEqual([2, '', false]);
        expect(refused).toStartWith(
            'awake.lid-refused: mac: system.root-refused: no face of Spwn on this Mac draws the question of the rights of an administrator, so none was asked, for this plan: keep the Mac awake with its lid closed (pmset -a disablesleep 1)',
        );
        expect([
            mac.ran.some((ran) => ran.startsWith('caffeinate')),
            again.startsWith('awake.lid-refused: mac: system.root-refused: '),
        ]).toStrictEqual([false, true]);
        expect([shown.kept?.for, letGo(held.holds[0])]).toStrictEqual([3600, false]);
    });

    test('testALidHeldClosedAndLetSleepAgainAreTwoPlansEachAskedOnItsOwn: the lid is held by one plan and let sleep by another', async () => {
        // Given - a laptop whose port of root gives its rights
        const a = kept();
        const mac = watched(newMachine('mac', awake()).on(laptop(85, false)).admitting(0));

        // When - it is kept with its lid closed, then turned off
        const shown = await a.keep(background(), mac, term('4h', { lid: true }));
        await a.off(background(), mac, {});

        // Then - the lid was held by its plan, the Mac by `caffeinate`, then the lid let sleep by its own plan
        expect(shown.kept?.lid).toBe(true);
        expect(mac.ran).toStrictEqual([
            batt,
            clock,
            ...holdingLid,
            'caffeinate -i -t 14400',
            ...freeingLid,
            batt,
            clock,
        ]);
    });

    test('testALidTheMacDoesNotLetBeHeldGivesTheRightsBack: a lid not held fails in its words, and is let sleep again', async () => {
        // Given - a laptop whose port of root answers every command exit 1
        const a = kept();
        const mac = watched(newMachine('mac', awake()).on(laptop(85, false)).admitting(1));

        // When - it is kept with its lid closed
        const refused = await a
            .keep(background(), mac, term('4h', { lid: true }))
            .then(answering)
            .catch(refusedWith);

        // Then - it fails, the rights are given back, the lid is let sleep again, and nothing holds the Mac
        expect(refused).toBe('awake.lid-not-held: mac: `pmset -a disablesleep 1` answered exit 1');
        expect(mac.ran).toStrictEqual([batt, clock, ...holdingLid, ...freeingLid]);
    });
});
