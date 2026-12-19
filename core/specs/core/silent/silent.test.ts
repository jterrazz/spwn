import { example } from '@spwn/extensions/example';
import { settled } from '@spwn/test/double';

import { fleet, released } from '../__setup__/machines.ts';

// value: the longest a read of the tree or the needs may take over four machines one of which is silent, in
// milliseconds: a silent guest costs one reading's time once, then nothing while its wait lasts (vision "Budgets",
// "A probe of a silent guest": 2 s, then backoff).
const budget = 3000;

// value: four running machines over the double of `tart`: dev, lab and ci, whose agents answer every command, and quiet,
// whose agent answers none, every command run in it held until the engine ends its run.
async function laid(): ReturnType<typeof fleet> {
    return await fleet(
        [
            { name: 'ci', running: true },
            { name: 'dev', running: true },
            { name: 'lab', running: true },
            { name: 'quiet', running: true },
        ],
        {
            extensions: [example()],
            guests: {
                answers: () => ({ errors: '', exit: 0, output: 'Linux\n' }),
                holds: (name) => name === 'quiet',
            },
        },
    );
}

// value: what a command of the program answers, and how long it took in milliseconds.
async function timed(
    run: () => Promise<readonly [number, string, string]>,
): Promise<{ readonly said: readonly [number, string, string]; readonly took: number }> {
    const began = performance.now();
    const said = await run();
    return { said, took: performance.now() - began };
}

afterEach(settled);

describe('silent', () => {
    afterEach(released);

    test('the needs of four machines one of which is silent are listed within the budget, the silent one saying since when its agent has not answered, twice in a row', async () => {
        // Given - ci, dev and lab answering, quiet silent
        const on = await laid();

        // When - the needs are listed, then listed again
        const first = await timed(async () => await on.run('needs', 'list'));
        const second = await timed(async () => await on.run('needs', 'list'));

        // Then - each within the budget, and quiet's check said unread because its agent has not answered
        expect([
            first.took < budget,
            second.took < budget,
            first.said[0],
            first.said[1].includes(
                'this check could not be read: its agent has not answered since',
            ),
            second.said[1].includes(
                'this check could not be read: its agent has not answered since',
            ),
        ]).toStrictEqual([true, true, 0, true, true]);
    });

    test('the tree of four machines one of which is silent is read within the budget, twice in a row', async () => {
        // Given - ci, dev and lab answering, quiet silent
        const on = await laid();

        // When - the tree is read, then read again
        const first = await timed(async () => await on.run('navigation', 'read'));
        const second = await timed(async () => await on.run('navigation', 'read'));

        // Then - each within the budget, and each names all four machines
        expect([
            first.took < budget,
            second.took < budget,
            first.said[0],
            ['ci', 'dev', 'lab', 'quiet'].every((name) =>
                second.said[1].includes(`machine/${name}`),
            ),
        ]).toStrictEqual([true, true, 0, true]);
    });

    test('a beat of the silent machine ends within the budget, twice in a row: its jobs are readings', async () => {
        // Given - ci, dev and lab answering, quiet silent
        const on = await laid();

        // When - quiet is beaten, then beaten again
        const first = await timed(async () => await on.run('engine', 'beat', 'quiet'));
        const second = await timed(async () => await on.run('engine', 'beat', 'quiet'));

        // Then - each within the budget
        expect([first.took < budget, second.took < budget]).toStrictEqual([true, true]);
    });
});
