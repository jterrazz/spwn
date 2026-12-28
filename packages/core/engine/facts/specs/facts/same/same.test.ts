import { settled } from '../../../__tests__/facts/clock.ts';
import { cups, Desk } from '../../../__tests__/facts/desk.ts';

// value: a desk whose one read names no act and is worth an hour, and which stands on a machine until another is made
// under its name.
function standing() {
    const machine: { made: string | undefined } = { made: 'first' };
    const whose = async (): Promise<string | undefined> => await Promise.resolve(machine.made);
    const desk = new Desk({ fresh: { after: [], most: 3600 }, whose });
    const another = (): void => {
        machine.made = 'second';
        desk.truth = 'two';
    };
    return { another, desk, machine };
}

describe('same', () => {
    test('an answer kept of a machine is never given for another of its name, though no act was said', async () => {
        // Given - the answer of a machine, and another made under its name in the same second
        const { another, desk } = standing();
        const first = await desk.ask();
        another();

        // When - the read is asked again, twice
        const asked = [await desk.ask(), await desk.ask()];

        // Then - it is of the machine there is, read once for it
        expect([first, ...asked]).toStrictEqual(['one', 'two', 'two']);
        expect(desk.reads).toBe(2);
    });

    test('a window that comes back holding the answer of the machine before drops it, and is told the new one alone', async () => {
        // Given - a window told of a machine, gone since, and another made under its name
        const { another, desk } = standing();
        const before = desk.watch();
        await desk.clock.pass(100);
        const [held] = before.told.flatMap(({ epoch, facts }) =>
            facts.map(({ rev }) => ({ epoch, rev })),
        );
        before.leave();
        await before.ended;
        another();

        // When - it comes back with what it holds
        const after = desk.watch({ rev: held?.rev }, { epoch: held?.epoch ?? '' });
        await desk.clock.pass(200);

        // Then - what it held is dropped whole, and nothing of the machine before is told
        expect(held?.rev).toBe(1);
        expect(after.told[0]).toMatchObject({ facts: [], whole: true });
        expect(after.told.flatMap((one) => cups(one))).toStrictEqual(['two']);
        after.leave();
        await after.ended;
    });

    test('a read under way as the name goes to another machine is made again, and its answer is never told', async () => {
        // Given - a read held back while another machine takes the name
        const { another, desk } = standing();
        desk.held = true;
        const watched = desk.watch();
        const asked = desk.ask();
        await settled();
        another();

        // When - it answers of the machine before, then of the one there is
        await desk.release();
        await desk.release();
        const answer = await asked;
        await desk.clock.pass(200);

        // Then - only the second is given
        expect(answer).toBe('two');
        expect(watched.told.flatMap((one) => cups(one))).toStrictEqual(['two']);
        watched.leave();
        await watched.ended;
    });

    test('a moment when nothing tells the machine leaves the answer as it was', async () => {
        // Given - the answer of a machine
        const { desk, machine } = standing();
        await desk.ask();

        // When - it is asked while the machine cannot be told, then while it can
        machine.made = undefined;
        const untold = await desk.ask();
        machine.made = 'first';
        const told = await desk.ask();

        // Then - it is the same answer, read once
        expect([untold, told, desk.reads]).toStrictEqual(['one', 'one', 1]);
    });
});
