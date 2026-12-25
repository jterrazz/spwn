import { settled } from '../__setup__/clock.ts';
import { cups, Desk } from '../__setup__/desk.ts';

describe('acts', () => {
    test('makes a fact stale when it begins and when it ends', async () => {
        // Given - a fact looked at, and an act that lasts
        const desk = new Desk();
        const watched = desk.watch();
        await desk.clock.pass(200);
        const ended = desk.acting('cups.wash');
        await settled();
        expect(desk.reads).toBe(2);
        desk.truth = 'two';
        ended();
        await desk.clock.pass(200);

        // Then - it was read at both, and told once, when it changed
        expect(desk.reads).toBe(3);
        expect(watched.told.map((one) => cups(one))).toStrictEqual([[], ['one'], ['two']]);
        watched.leave();
        await watched.ended;
    });

    test('touches no fact that does not name it', async () => {
        // Given - an answer kept, and an act on something else
        const desk = new Desk();
        await desk.ask();
        desk.acting('plates.wash')();
        await desk.ask();

        // Then - it is still the one kept
        expect(desk.reads).toBe(1);
    });

    test('sees what it just did while it runs', async () => {
        // Given - an answer kept, and an act that changes it and reads it before it ends
        const desk = new Desk();
        await desk.ask();
        const ended = desk.acting('cups.wash');
        await desk.ask();
        desk.truth = 'two';

        // Then - the act reads the truth
        const said = await desk.ask();
        expect(said).toBe('two');
        ended();
    });

    test('has a read it crossed made once more', async () => {
        // Given - a read under way that saw the cups as they were, and an act that changes them
        const desk = new Desk();
        desk.held = true;
        const asked = desk.ask();
        await settled();
        desk.act(() => {
            desk.truth = 'two';
        });
        await desk.release();
        await desk.release();

        // Then - who asked has what the act left
        const said = await asked;
        expect(said).toBe('two');
        expect(desk.reads).toBe(2);
    });

    test('has a read crossed twice shown, and said stale', async () => {
        // Given - a fact looked at, whose read an act crosses, and crosses again
        const desk = new Desk();
        desk.held = true;
        const watched = desk.watch();
        await settled();
        for (const truth of ['two', 'three']) {
            desk.act(() => {
                desk.truth = truth;
            });
            await desk.release();
        }
        await desk.clock.pass(100);
        expect(cups(watched.told.at(-1))).toStrictEqual(['two~']);

        // Then - it is read again, and told once more when it rests
        await desk.release();
        await desk.clock.pass(100);
        expect(cups(watched.told.at(-1))).toStrictEqual(['three']);
        expect(watched.told).toHaveLength(3);
        watched.leave();
        await watched.ended;
    });
});
