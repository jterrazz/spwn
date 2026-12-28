import { thisMac } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Last, Own } from '../../../../facts/contract/lasting.ts';
import { fleet, needsOf, stopped } from '../../../__tests__/findings/mac.ts';
import { compose } from '../../../composition.ts';
import type { Check } from '../../../composition.ts';

// value: how long a read is given to end, in milliseconds.
const turn = 5;

// value: when the word of dev was read, then the others, on the clock of this Mac.
const morning = new Date(2026, 11, 22, 9, 12).getTime();
const noon = new Date(2026, 11, 22, 12, 0).getTime();

// value: a stand-in for the table of facts: it hands the last word of each key at once, dated, and reads it again behind
// once told that word is old; one said too old to be said is why the check fails. The table's own proofs hold the rest.
function worded(held: { readonly old: boolean; readonly past: boolean }): Last {
    return <T extends object>({ read }: Own<T>) => {
        const words = new Map<string, Promise<T>>();
        const again = async (key: string): Promise<void> => {
            const word = await read(background(), key).catch(() => undefined);
            if (word !== undefined) {
                words.set(key, Promise.resolve(word));
            }
        };
        return async (context, key) => {
            const at = key.startsWith('dev') ? morning : noon;
            if (held.past) {
                return { failure: stopped.of(key), since: at };
            }
            const word = words.get(key) ?? read(context, key);
            if (words.has(key) && held.old) {
                void again(key);
            }
            words.set(key, word);
            try {
                return { at, said: await word };
            } catch (error) {
                return { failure: error instanceof Error ? error : new Error(String(error)) };
            }
        };
    };
}

// value: a brick judged from the last word of its one check, on This Mac and on dev, whose creation the proof moves.
function desk() {
    const held = {
        creation: 'first',
        fails: false,
        moving: false,
        old: false,
        past: false,
        reads: [] as string[],
        slow: (_machine: string): void => undefined,
    };
    const check: Check = {
        kept: { fresh: { after: ['machines.*'], most: 60 }, name: 'disk' },
        name: 'disk',
        read: async (_context, machine) => {
            held.reads.push(machine);
            held.slow(machine);
            if (held.fails) {
                throw stopped.of(machine);
            }
            return await Promise.resolve([{ repair: 'free some space', says: 'full' }]);
        },
    };
    const { calls } = compose({
        checks: [check],
        clock: { now: () => new Date(2026, 11, 22, 12, 5) },
        lasting: {
            creation: async (_context, machine) =>
                await Promise.resolve(machine === 'dev' ? held.creation : ''),
            last: worded(held),
        },
        machines: fleet(thisMac, 'dev'),
        moving: (machine) => machine === 'dev' && held.moving,
    });
    const listed = async (): Promise<readonly string[]> => {
        const { needs } = await needsOf(calls);
        await Bun.sleep(turn);
        return needs.map(({ id, machine, says }) => `${machine}: ${says} ${id}`);
    };
    return { calls, held, listed, reads: () => held.reads.splice(0).toSorted() };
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

    test('a need stays as it was while its word may be said, though its check be stale, then fail', async () => {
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

    test('the list is as old as the oldest word it stands on, never as the moment it was asked', async () => {
        // Given - the word of dev read in the morning, the one of This Mac at noon
        const { calls } = desk();

        // When - the needs are listed five minutes past noon
        const { at } = await needsOf(calls);

        // Then - the list is of the morning
        expect(at).toBe(new Date(morning).toISOString());
    });

    test('a check whose word is too old and cannot be read again is a need that says since when, always the same', async () => {
        // Given - the needs listed once, then no word fit to say
        const { calls, held, listed } = desk();
        await listed();
        held.past = true;

        // When - they are listed twice
        const first = await needsOf(calls);
        const again = await needsOf(calls);

        // Then - each machine says since when it was not checked, is counted, and is not told again
        expect(first.needs.map(({ says, unread }) => [says, unread])).toStrictEqual([
            ['not checked since December 22 at 12:00: the machine is stopped', true],
            ['not checked since December 22 at 09:12: the machine is stopped', true],
        ]);
        expect(first.counts.map(({ needs }) => needs)).toStrictEqual([1, 1]);
        expect(again.needs).toStrictEqual(first.needs);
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

    test('a machine that starts is asked nothing and raises no doubt, and is read once it is up', async () => {
        // Given - dev being started, its guest answering nothing yet
        const { held, listed, reads } = desk();
        held.moving = true;

        // When - the needs are listed while it starts, then once it is up
        const during = await listed();
        const asked = reads();
        held.moving = false;
        const after = await listed();

        // Then - it needed nothing meanwhile, and its check was read after
        expect([during.length, asked]).toStrictEqual([1, ['This Mac']]);
        expect([after.length, reads()]).toStrictEqual([2, ['dev']]);
    });

    test('what a check found of a machine that began to stop meanwhile is dropped', async () => {
        // Given - a check of dev that ends after dev began to stop
        const { held, listed } = desk();
        held.slow = (machine) => {
            held.moving ||= machine === 'dev';
        };

        // When - the needs are listed
        const needs = await listed();

        // Then - only This Mac needs something
        expect(needs.map((need) => need.split(':')[0])).toStrictEqual(['This Mac']);
    });

    test('what a check found of a machine that stopped meanwhile is no last word of it', async () => {
        // Given - a check of dev that ended while dev was stopping, and dev settled since
        const { held, listed, reads } = desk();
        held.slow = (machine) => {
            held.moving ||= machine === 'dev';
        };
        await listed();
        Object.assign(held, { moving: false, slow: () => undefined });
        reads();

        // When - the needs are listed
        const needs = await listed();

        // Then - dev was read again
        expect([needs.length, reads()]).toStrictEqual([2, ['dev']]);
    });
});
