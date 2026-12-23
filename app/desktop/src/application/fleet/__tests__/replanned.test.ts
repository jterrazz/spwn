import { describe, expect, test } from 'vitest';

import type { Act } from '../acts.ts';
import type { Fleet } from '../gateway.ts';
import { knowing } from '../known.ts';
import type { Call } from '../model.ts';
import { reviewed } from '../reviewed.ts';
import { call, engine } from './engine.ts';

const ON = 'development-linux';
const REMOVING: readonly Call[] = [
    call('accounts.sign-out', { account: 'github', on: ON }),
    call('automations.remove', { label: 'com.example.sync', on: ON }),
    call('ports.unshare', { on: ON, port: '3000' }),
    call('storage.free', { device: ON }),
    call('storage.move', { on: ON, plugin: 'npm' }),
];
const every = (): boolean => true;

// value: an act reviewed, asked and sent, over plans that come in turn: steps, or why they do not come.
async function removing(about: Call, plans: readonly (Error | readonly string[])[]) {
    const [asked, sent]: [Act[], Call[]] = [[], []];
    let read = 0;
    const plan: NonNullable<Fleet['plan']> = async () => {
        const next = plans[read++] ?? new Error('No more plans.');
        if (next instanceof Error) {
            throw next;
        }
        return await Promise.resolve(next);
    };
    const source = {
        built: every,
        plan,
        run: async (one: Call) => {
            sent.push(one);
            return await Promise.resolve({ kind: 'done', said: 'Done' } as const);
        },
    };
    const { ask, run } = knowing({
        ask: async (act) => {
            asked.push(act);
            return await Promise.resolve(
                act.typed === undefined ? { kind: 'yes' } : { kind: 'typed', name: act.typed },
            );
        },
        source,
        tell: () => undefined,
        view: () => engine,
    });
    const act = await reviewed(about, engine, source);
    if (act === undefined) {
        throw new Error('no question');
    }
    const answer = (await ask(act)) ?? { kind: 'yes' };
    return { asked, end: await run(act.call, answer), run, sent };
}

describe('replanned', () => {
    test.each(REMOVING)('$name leaves once its plan says the same again', async (about) => {
        // Given - the same plan, but for the size of its folder
        const { asked, end, sent } = await removing(about, [
            ['Empty /home/a: 12 MB'],
            ['Empty /home/a: 13 MB'],
        ]);

        // Then - one question, one act
        expect([asked.length, sent.length, end.kind]).toStrictEqual([1, 1, 'done']);
    });

    test.each(REMOVING)('$name sends nothing when its plan fails or comes late', async (about) => {
        // Given - a plan read for the question, and none after the yes
        const { end, sent } = await removing(about, [['One step'], new Error('no engine answers')]);

        // Then - it says why, and that nothing left
        expect(sent).toStrictEqual([]);
        expect(end).toStrictEqual({
            kind: 'refused',
            said: 'No engine answers. Nothing was sent.',
        });
    });

    test.each(REMOVING)(
        '$name is asked again when its plan names something else',
        async (about) => {
            // Given - another thing in its place after the yes, then the same twice
            const { asked, end, sent } = await removing(about, [
                ['Take a'],
                ['Take b'],
                ['Take b'],
            ]);

            // Then - the second question shows it openly, asks the same name, and it alone sends
            expect(asked.map((act) => act.typed)).toStrictEqual([asked[0]?.typed, asked[0]?.typed]);
            expect(asked[1]?.consequences).toStrictEqual([{ text: 'Take b' }]);
            expect(asked[1]?.body).toContain('changed since you were asked');
            expect([sent.length, end.kind]).toStrictEqual([1, 'done']);
        },
    );

    test.each(REMOVING)('$name is never sent without its question', async (about) => {
        // Given - the guard, and a call it was not asked
        const { run, sent } = await removing(about, [['One step'], ['One step']]);
        const before = sent.length;

        // Then - a yes from elsewhere sends nothing
        const end = await run({ ...about }, { kind: 'yes' });
        expect([sent.length - before, end.kind]).toStrictEqual([0, 'refused']);
    });
});
