import { thisMac } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Own } from '../../../../facts/contract/lasting.ts';
import { compose } from '../../../composition.ts';
import type { Check } from '../../../composition.ts';
import { fleet, needsOf, stopped } from '../__setup__/mac.ts';

// value: how long a read is given to end, in milliseconds.
const turn = 5;

// value: a stand-in for the table of facts: it hands the last word of each key at once and, once told that word is old,
// reads it again behind. The table's own proofs hold the rest.
function worded(isOld: () => boolean) {
    return <T>({ read }: Own<T>) => {
        const words = new Map<string, Promise<T>>();
        const again = async (key: string): Promise<void> => {
            const word = await read(background(), key).catch(() => undefined);
            if (word !== undefined) {
                words.set(key, Promise.resolve(word));
            }
        };
        return async (context: Parameters<Own<T>['read']>[0], key: string): Promise<T> => {
            const word = words.get(key);
            if (word === undefined) {
                const first = read(context, key);
                words.set(key, first);
                return await first;
            }
            if (isOld()) {
                void again(key);
            }
            return await word;
        };
    };
}

// value: a brick judged from the last word of its one check, on This Mac and on dev, whose creation the proof moves.
function desk() {
    const held = { creation: 'first', fails: false, old: false, reads: [] as string[] };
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
            last: worded(() => held.old),
        },
        machines: fleet(thisMac, 'dev'),
    });
    const listed = async (): Promise<readonly string[]> => {
        const { needs } = await needsOf(calls);
        await Bun.sleep(turn);
        return needs.map(({ id, machine, says }) => `${machine}: ${says} ${id}`);
    };
    return { held, listed, reads: () => held.reads.splice(0).toSorted() };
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
        // Given - the needs listed once, then each word old, and the reads after it failing
        const { held, listed, reads } = desk();
        const first = await listed();
        Object.assign(held, { fails: true, old: true });
        reads();

        // When - they are listed twice
        const stale = await listed();
        const asked = reads();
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
