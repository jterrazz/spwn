import { settled } from '../__setup__/clock.ts';
import { cups, Desk } from '../__setup__/desk.ts';

// value: a chance that says the same each time it is given the same seed.
function chance(seed: number): (below: number) => number {
    let state = seed;
    return (below) => {
        state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
        return Math.floor((state / 2_147_483_648) * below);
    };
}

// value: what one step may do, drawn by its number: an act that begins, one that changes the cups and ends, a call, a
// reader that comes, one that leaves, time that passes, and the reads held back let go.
function steps(desk: Desk, draw: (below: number) => number) {
    const acts: (() => void)[] = [];
    const asked: Promise<string>[] = [];
    const watched = [desk.watch()];
    const each: readonly ((step: number) => Promise<void> | void)[] = [
        () => {
            acts.push(desk.acting('cups.wash'));
        },
        (step) => {
            const ended = acts.shift();
            if (ended !== undefined) {
                desk.truth = String(step);
                ended();
            }
        },
        () => {
            asked.push(desk.ask());
        },
        () => {
            watched.push(desk.watch());
        },
        () => {
            if (watched.length > 1) {
                watched.pop()?.leave();
            }
        },
        async () => {
            await desk.clock.pass(draw(300));
        },
        async () => {
            await desk.release();
        },
    ];
    return { acts, asked, each, watched };
}

describe('crossings', () => {
    test.each(Array.from({ length: 200 }, (_, seed) => seed + 1))(
        'acts, reads and readers that cross end on the truth, seed %d',
        async (seed) => {
            // Given - a hundred steps drawn from the seed, over reads that are held back
            const draw = chance(seed);
            const desk = new Desk({ fresh: { after: ['cups.*'], most: 60 } });
            desk.held = true;
            const { acts, asked, each, watched } = steps(desk, draw);
            for (let step = 0; step < 100; step += 1) {
                await each[draw(each.length)]?.(step);
            }

            // When - everything ends
            for (const ended of acts) {
                ended();
            }
            desk.held = false;
            for (let turn = 0; turn < 4; turn += 1) {
                await desk.release();
            }
            await desk.clock.pass(400);
            const last = watched.map(({ told }) =>
                cups(told.findLast(({ facts }) => facts.length > 0)),
            );
            for (const one of watched) {
                one.leave();
                await one.ended;
            }
            await Promise.all(asked);
            await settled();

            // Then - each reader was told the truth last, unmarked, every call was answered, and no timer waits
            expect(last).toStrictEqual(watched.map(() => [desk.truth]));
            expect(desk.clock.waiting()).toBe(0);
        },
    );
});
