import { describe, expect, test } from 'vitest';

import type { Act } from '../acts.ts';
import { actOf } from '../acts.ts';
import type { Known, Ran } from '../gateway.ts';
import { knowing } from '../known.ts';
import type { Call } from '../model.ts';
import { call, engine } from './engine.ts';

const ID = 'domekitchen-linux';
const every = (): boolean => true;

// value: a deletion asked of a source that says what it knows of the machine, then what each call became.
async function deleting(
    reads: readonly (Known | undefined)[],
    became: readonly Ran[],
    about: Call = call('machines.delete', { name: ID }),
) {
    const [asked, ran, told]: [Act[], Call[], string[]] = [[], [], []];
    let read = 0;
    const { ask, run } = knowing({
        ask: async (act) => {
            asked.push(act);
            return act.typed === undefined ? { kind: 'yes' } : { kind: 'typed', name: act.typed };
        },
        source: {
            built: every,
            known: async () => reads[read++],
            run: async (sent) => {
                ran.push(sent);
                return became[ran.length - 1] ?? { kind: 'done', said: 'Deleted' };
            },
        },
        tell: (said) => {
            told.push(said);
        },
        view: () => engine,
    });
    const act = actOf(about, engine, every);
    const answer = await ask(act);
    const end = await run(act.call, answer ?? { kind: 'yes' });
    return { asked, end, marks: ran.map((one) => one.shown?.mark), told };
}

describe('known', () => {
    test('a machine renamed while its question was open is asked again before anything is sent', async () => {
        // Given - another name read than the one shown
        const now = { mark: 'b', name: 'renamed' };
        const { asked, end, marks } = await deleting([now, now], []);

        // Then - the second question is for the present name, and it alone sends
        expect(asked.map((one) => one.typed)).toStrictEqual([ID, 'renamed']);
        expect(marks).toStrictEqual(['b']);
        expect(end.kind).toBe('done');
    });

    test('a machine that cannot be read again is not deleted', async () => {
        // Given - an engine that no longer answers
        const { asked, end, marks, told } = await deleting([undefined], []);

        // Then - nothing sent, and said where it is seen
        const said = 'The machine could not be read again. Nothing was deleted.';
        expect([asked.length, marks, told]).toStrictEqual([1, [], [said]]);
        expect(end).toStrictEqual({
            kind: 'refused',
            said,
        });
    });

    test('a refusal with nothing to ask again ends there', async () => {
        // Given - a guest that is another's
        const strange: Ran = { kind: 'refused', said: 'Not the one' };
        const { asked, end } = await deleting([{ mark: 'a', name: ID }], [strange]);

        // Then - one question
        expect(asked).toHaveLength(1);
        expect(end).toStrictEqual(strange);
    });

    test.each(['images.delete', 'images.update'])(
        '%s of an image found in doubt after its question asks it once, then sends the mark read',
        async (name) => {
            // Given - a list with no doubt, and an engine that has one now
            const now = {
                mark: 'doubt:0123456789abcdef',
                name: 'macos',
                proof: 'unproved' as const,
            };
            const about = call(name, { image: 'macos' });
            const { asked, end, marks } = await deleting([now, now], [], about);

            // Then - the doubt is said before the one call that answers it
            expect(asked).toHaveLength(2);
            expect(asked[1]).toMatchObject({ danger: true, typed: 'macos' });
            expect(asked[1]?.body).toContain('Spwn cannot be sure it made this image');
            expect(marks).toStrictEqual([now.mark]);
            expect(end.kind).toBe('done');
        },
    );

    test('an image that changed under its question is asked about again, never sent alone', async () => {
        // Given - a doubt already said, refused because the guest is another one now
        const [old, now] = ['doubt:0123456789abcdef', 'doubt:fedcba9876543210'].map((mark) => ({
            mark,
            name: 'macos',
            proof: 'unproved' as const,
        }));
        const about: Call = { ...call('images.delete', { image: 'macos' }), unproved: true };
        const changed: Ran = { again: { changed: true }, kind: 'refused', said: 'changed' };
        const { asked, marks } = await deleting([old, now], [changed], about);

        // Then - a second question, and its own mark
        expect(asked).toHaveLength(2);
        expect(asked[1]?.body).toContain('This image changed since you were asked.');
        expect(marks).toStrictEqual([old?.mark, now?.mark]);
    });
});
