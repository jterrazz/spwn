import { describe, expect, test } from 'vitest';

import type { Act } from '../acts.ts';
import { actOf } from '../acts.ts';
import type { Known, Ran } from '../gateway.ts';
import { knowing } from '../known.ts';
import type { Call } from '../model.ts';
import { call, engine } from './engine.ts';

const ID = 'domekitchen-linux';
const CHANGED: Ran = { again: { changed: true }, kind: 'refused', said: 'changed' };
const DONE: Ran = { kind: 'done', said: 'Done' };
const every = (): boolean => true;
const follow = call('machinefile.follow', { machine: ID, machinefile: 'webdev' });
const setting: Call = {
    ...call('settings.set', { name: 'timezone', value: 'off' }),
    level: { kind: 'machine', machine: ID },
};

// value: a yes given to an act on a machine whose marks are read in turn, then what each call sent became.
async function answered(
    about: Call,
    reads: readonly (Known | undefined)[],
    became: readonly Ran[],
) {
    const [asked, sent, read]: [Act[], Call[], Call[]] = [[], [], []];
    const { ask, run } = knowing({
        ask: async (act) => {
            asked.push(act);
            return { kind: 'yes' };
        },
        source: {
            built: every,
            known: async (one) => reads[read.push(one) - 1],
            run: async (one) => became[sent.push(one) - 1] ?? DONE,
        },
        tell: () => {},
        view: () => engine,
    });
    const act = actOf(about, engine, every);
    const answer = await ask(act);
    const end = await run(act.call, answer ?? { kind: 'yes' });
    return { asked, end, marks: sent.map((one) => one.marks), read };
}

describe('stood', () => {
    test.each([
        follow,
        setting,
        call('rules.choose', { choice: 'off', machine: ID, rule: 'security' }),
        call('machinefile.apply', { machines: [ID], seen: ['0123456789abcdef'] }),
        call('settings.unset', { for: ID, name: 'timezone' }),
        call('settings.refresh', { machine: ID, name: 'timezone' }),
    ])('$name leaves with the mark its machine had when the question opened', async (about) => {
        // Given - a machine read as its question opens
        const { asked, end, marks, read } = await answered(about, [{ mark: 'a', name: ID }], []);

        // Then - one read of it, one question, and its mark beside the yes
        expect(read).toStrictEqual([{ inputs: { name: ID }, name: 'machines.show' }]);
        expect(asked).toHaveLength(1);
        expect(marks).toStrictEqual([{ [ID]: 'a' }]);
        expect(end).toStrictEqual(DONE);
    });

    test('a machine made again since is asked about again, never sent on the first yes', async () => {
        // Given - the engine's refusal of the first mark
        const reads = ['a', 'b'].map((mark) => ({ mark, name: ID }));
        const { asked, end, marks } = await answered(follow, reads, [CHANGED]);

        // Then - a second question that says so, and its own mark
        expect(asked.map((one) => one.body)).toStrictEqual([
            asked[0]?.body,
            'It changed since it was shown. Nothing was done.',
        ]);
        expect(marks).toStrictEqual([{ [ID]: 'a' }, { [ID]: 'b' }]);
        expect(end).toStrictEqual(DONE);
    });

    test.each([
        [undefined, 'could not be read again. Nothing was done.'],
        [{ name: ID }, 'Spwn cannot tell '],
    ])('a machine read as %j is doubt: said, and nothing sent', async (now, said) => {
        // Given - no mark to answer with
        const { end, marks } = await answered(follow, [now], []);

        // Then - refused in a true sentence
        expect(marks).toStrictEqual([]);
        expect(end.kind).toBe('refused');
        expect(end.said).toContain(said);
    });

    test('of several machines, the one that changed is said beside those done', async () => {
        // Given - the second of two made again
        const about = call('machinefile.apply', { machines: [ID, ID], seen: ['a', 'b'] });
        const now = { mark: 'a', name: ID };
        const { asked, end } = await answered(about, [now, now], [{ ...CHANGED, completed: 1 }]);

        // Then - no claim that nothing was done, and no second question
        expect(asked).toHaveLength(1);
        expect(end.said).toBe(
            '1 of 2 done. The next one changed since it was shown, and nothing was done on it.',
        );
    });

    test('a setting of This Mac or of every machine is on no machine to mark', async () => {
        // Given - a level that names none
        const shared: Call = { ...setting, level: { kind: 'all' } };
        const { marks, read } = await answered(shared, [], []);

        // Then - no read, no mark, and it runs
        expect(read).toStrictEqual([]);
        expect(marks).toStrictEqual([{}]);
    });
});
