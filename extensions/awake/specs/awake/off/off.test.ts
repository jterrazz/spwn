import { background } from '@spwn/core/engine/extensiontest';
import type { Context } from '@spwn/core/extension';
import { settled } from '@spwn/test/double';

import { awake } from '../../../extension.ts';
import { ends, lidOwed } from '../../../internal/application/awake.ts';
import { answering, kept, letGo, refusedWith, term } from '../__setup__/awake.ts';
import { at, laptop, moment, on } from '../__setup__/laptop.ts';

describe('off', () => {
    afterEach(settled);

    test('testOffLetsTheMacGoAndIsRefusedWhenNothingHolds: off ends the keep-awake, and is refused when none holds', async () => {
        // Given - a laptop nothing holds
        const a = kept();
        const mac = on(laptop(85, false));

        // When - it is turned off, kept for 30 minutes, and turned off again
        const none = await a.off(background(), mac, {}).then(answering, refusedWith);
        await a.keep(background(), mac, term('30m'));
        const shown = await a.off(background(), mac, {});

        // Then - the first is refused, the second lets the hold go
        expect([none, shown.kept]).toStrictEqual(['awake.not-kept: mac', null]);
        expect([mac.holds.length, letGo(mac.holds[0])]).toStrictEqual([1, true]);
    });

    test('testAnEngineThatShutsDownLetsTheMacGo: the hold ends with the context of the call that asked it', async () => {
        // Given - an engine whose context ends as it shuts down
        const shutdown = new AbortController();
        const context: Context = { signal: shutdown.signal, values: background().values };
        const mac = on(laptop(85, false));
        await kept().keep(context, mac, term('4h'));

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
        await a.keep(background(), mac, term('4h'));
        const unplugged = on(laptop(70, true, 1));

        // When - the guard beats once it is unplugged, then after a keep that stays on battery, then at its term
        await a.guard(background(), unplugged, at(1));
        const ended = await unplugged.history(background(), ends);
        const first = letGo(mac.holds[0]);
        await a.keep(background(), mac, term('1h', { battery: true }));
        await a.guard(background(), unplugged, at(1));
        const shown = await a.show(background(), mac, {});
        const late = on(laptop(85, false, 60));
        await a.guard(background(), late, at(60));
        const termed = await late.history(background(), ends);

        // Then - nothing was asked of the idle Mac, the unplugged one ended and said why, and the term was said
        expect(idle.ran).toStrictEqual([]);
        expect([ended, first, shown.kept === null]).toStrictEqual([
            ['{"why":"unplugged"}'],
            true,
            false,
        ]);
        expect(termed).toStrictEqual(['{"why":"term"}']);
    });

    test('the guard that ends a keep-awake runs whatever the switch says, and a lid record it cannot read is not called held', () => {
        // Given - the extension as the engine holds it

        // When - its jobs are read, and a record no build of it wrote is asked what it owes
        const jobs = (awake().jobs ?? []).map((one) => [one.name, one.releases]);

        // Then - the guard only lets go, and the record is unread rather than held
        expect(jobs).toStrictEqual([['guard', true]]);
        expect(() => lidOwed('{"held":"yes"}')).toThrow('no word of the lid');
    });
});
