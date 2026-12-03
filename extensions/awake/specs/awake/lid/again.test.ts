import { background, newMachine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';

import { awake } from '../../../extension.ts';
import { Awake, holdLid, lid } from '../../../internal/application/awake.ts';
import {
    batt,
    clock,
    freeingLid,
    holdingLid,
    kept,
    laptop,
    on,
    refusal,
    refusing,
    starts,
    term,
    watched,
} from '../__setup__/laptop.ts';

describe('again', () => {
    afterEach(settled);

    test('testASecondLidHeldClosedLetsTheFirstGoBeforeItAsks: the first lid sleeps again before the second is asked', async () => {
        // Given - a laptop whose holds last until let go, and whose port of root gives its rights
        const hold = starts();
        const mac = watched(newMachine('mac', awake()).on(laptop(85, false)).admitting(0), {
            lasting: true,
            started: hold.started,
        });
        const a = new Awake();

        // When - it is kept with its lid closed for 4 hours, then for 1, then the engine ends
        await a.keep(background(), mac, term('4h', { lid: true }));
        await hold.next();
        await a.keep(background(), mac, term('1h', { lid: true }));
        await hold.next();
        await a.ends(background());
        const record = await mac.history(background(), lid);

        // Then - each lid was let sleep before the next was asked, and the record says it is free
        expect(mac.ran).toStrictEqual([
            batt,
            clock,
            ...holdingLid,
            'caffeinate -i -t 14400',
            batt,
            clock,
            ...freeingLid,
            ...holdingLid,
            'caffeinate -i -t 3600',
            ...freeingLid,
        ]);
        expect(record.at(-1)).toBe('{"held":false}');
    });

    test('testARefusedSecondLidSaysTheFirstWasLetGo: a second lid refused leaves nothing held, and says the first was let go', async () => {
        // Given - a laptop whose holds last until let go, whose port refuses the lid once told to, kept with its lid closed
        const hold = starts();
        let refuses = false;
        const base = watched(newMachine('mac', awake()).on(laptop(85, false)).admitting(0), {
            lasting: true,
            started: hold.started,
        });
        const mac = refusing(base, () => refuses, holdLid);
        const a = new Awake();
        await a.keep(background(), mac, term('4h', { lid: true }));
        await hold.next();

        // When - the port refuses, and the lid is asked again
        refuses = true;
        const refused = await refusal(a.keep(background(), mac, term('1h', { lid: true })));
        const last = mac.ran.slice(-3);
        const shown = await a.show(background(), mac, {});
        const record = await mac.history(background(), lid);

        // Then - the refusal says the first was let go, its lid slept again, nothing holds, and the record says free
        expect(refused).toBe(
            'awake.lid-refused: mac: the keep-awake that held the lid was let go first: the owner did not give the rights',
        );
        expect([last, shown.kept, record.at(-1)]).toStrictEqual([
            freeingLid,
            null,
            '{"held":false}',
        ]);
    });

    test('testALidLeftHeldByAKilledEngineSleepsAgainAsTheNextOneOpens: the next engine lets the lid sleep once, and clears the record', async () => {
        // Given - an engine killed while its keep-awake held the lid
        const mac = on(laptop(85, false));
        mac.held.admitting(0);
        const killed = new Awake();
        killed.start = async () => {
            await Promise.resolve();
        };
        await killed.keep(background(), mac, term('4h', { lid: true }));
        const before = await mac.history(background(), lid);
        mac.ran.splice(0);

        // When - the next engine opens, twice
        const again = kept();
        await again.opens(background(), mac);
        const first = [...mac.ran];
        mac.ran.splice(0);
        await again.opens(background(), mac);

        // Then - the record said held, the first opening let the lid sleep, and the second asked nothing
        expect([before, first, mac.ran]).toStrictEqual([['{"held":true}'], freeingLid, []]);
    });

    test('testAnEngineThatEndsWaitsForTheLidToSleepAgain: the engine that ends lets the lid sleep before it returns', async () => {
        // Given - a laptop whose holds last until let go, kept with its lid closed
        const mac = watched(newMachine('mac', awake()).on(laptop(85, false)).admitting(0), {
            lasting: true,
        });
        const a = new Awake();
        await a.keep(background(), mac, term('4h', { lid: true }));

        // When - the engine ends
        await a.ends(background());
        const record = await mac.history(background(), lid);

        // Then - the lid slept again and the rights were given back before it returned, and the record is cleared
        expect([mac.ran.slice(-2), record]).toStrictEqual([
            ['root: pmset -a disablesleep 0', 'ended'],
            ['{"held":false}'],
        ]);
    });
});
