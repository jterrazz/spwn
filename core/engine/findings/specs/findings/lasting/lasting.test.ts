import { thisMac } from '../../../../../extension/machine.ts';
import { compose as composeFacts } from '../../../../facts/composition.ts';
import { compose } from '../../../composition.ts';
import type { Check } from '../../../composition.ts';
import { fleet, needsOf, stopped } from '../__setup__/mac.ts';

// value: how long a read is given to end, in milliseconds.
const turn = 5;

// value: a brick judged from a table that keeps the last word of its one check, on This Mac and on dev, whose clock and
// creation the proof moves. The check says how many times it was read, unless it fails.
function desk() {
    const held = { creation: 'first', fails: false, now: 1000, reads: [] as string[] };
    const facts = composeFacts({
        after: () => () => undefined,
        calls: [],
        late: (about) => stopped.of(about),
        now: () => held.now,
    });
    const check: Check = {
        kept: { fresh: { after: ['machines.*'], most: 60 }, name: 'disk' },
        name: 'disk',
        read: async (_context, machine) => {
            held.reads.push(machine);
            if (held.fails) {
                throw stopped.of(machine);
            }
            return await Promise.resolve([{ repair: 'free some space', says: 'full' }]);
        },
    };
    const { calls } = compose({
        checks: [check],
        lasting: {
            creation: async (_context, machine) =>
                await Promise.resolve(machine === 'dev' ? held.creation : ''),
            last: facts.last,
        },
        machines: fleet(thisMac, 'dev'),
    });
    const listed = async (): Promise<readonly string[]> => {
        const { needs } = await needsOf(calls);
        await Bun.sleep(turn);
        return needs.map(({ id, machine, says }) => `${machine}: ${says} ${id}`);
    };
    return { acting: facts.acting, held, listed, reads: () => held.reads.splice(0).toSorted() };
}

describe('lasting', () => {
    test('the needs of a machine are judged from the last word of each check, which reads it once', async () => {
        // Given - the needs of This Mac and of dev, listed once
        const { listed, reads } = desk();
        const first = await listed();
        const read = reads();

        // When - they are listed again
        const again = await listed();

        // Then - each machine was read under its whole name, and nothing read the second time
        expect([read, reads()]).toStrictEqual([['This Mac', 'dev'], []]);
        expect([first.length, again]).toStrictEqual([2, first]);
    });

    test('a need stays as it was while its check is stale, then while it fails', async () => {
        // Given - the needs listed once, then an act that may have changed them, whose reads fail
        const { acting, held, listed, reads } = desk();
        const first = await listed();
        held.fails = true;
        acting('machines.stop')();
        reads();

        // When - they are listed twice, each time an hour later
        held.now += 3_600_000;
        const stale = await listed();
        const asked = reads();
        held.now += 3_600_000;
        const failed = await listed();

        // Then - each says the needs of the first time under the same id, so none is told again, and asked behind it
        expect([stale, failed]).toStrictEqual([first, first]);
        expect(asked).toStrictEqual(['This Mac', 'dev']);
    });

    test('a machine made again under the name of another is read for itself', async () => {
        // Given - the needs listed once, then dev made again
        const { held, listed, reads } = desk();
        await listed();
        reads();
        held.creation = 'second';

        // When - they are listed again
        await listed();

        // Then - dev alone was read
        expect(reads()).toStrictEqual(['dev']);
    });
});
