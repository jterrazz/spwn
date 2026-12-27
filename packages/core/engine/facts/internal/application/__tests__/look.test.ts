import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { Look } from '../look.ts';

const key = Symbol('machines');

// value: a look that counts itself, on a clock the proof moves.
function counted() {
    const held = { now: 1000, taken: 0 };
    const look = new Look(
        (context) => {
            held.taken += 1;
            return { ...context, values: new Map([...context.values, [key, held.taken]]) };
        },
        () => held.now,
    );
    const seen = (context: Context = background()): unknown => look.within(context).values.get(key);
    return { held, look, seen };
}

describe('look', () => {
    test('the reads that begin within a tenth of a second share one look, and the next takes its own', () => {
        // Given - a read, one a tenth of a second later, one after that, and one whose clock went back
        const { held, seen } = counted();
        const first = seen();
        held.now += 100;
        const beside = seen();
        held.now += 1;
        const later = seen();
        held.now -= 500;

        // Then - the first two saw the same
        expect([first, beside, later, seen()]).toStrictEqual([1, 1, 2, 3]);
    });

    test('a read that begins after an act looks again', () => {
        // Given - a read, then what an act may have changed
        const { look, seen } = counted();
        const before = seen();
        look.drop();

        // Then - the next one saw another
        expect([before, seen()]).toStrictEqual([1, 2]);
    });

    test('a read keeps its own signal and values beside the look it shares', () => {
        // Given - a context with a value of its own
        const { look } = counted();
        const own = Symbol('own');
        const context = { ...background(), values: new Map([[own, 'mine']]) };
        const shared = look.within(context);

        // Then - it holds both
        expect([shared.values.get(own), shared.values.get(key)]).toStrictEqual(['mine', 1]);
        expect(shared.signal).toBe(context.signal);
    });
});
