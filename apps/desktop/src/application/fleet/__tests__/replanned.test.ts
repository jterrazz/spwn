import { describe, expect, test } from 'vitest';

import type { Act } from '../acts.ts';
import type { Fleet, Ran } from '../gateway.ts';
import { knowing } from '../known.ts';
import type { Call } from '../model.ts';
import { reviewed } from '../reviewed.ts';
import { call, engine } from './engine.ts';

const ON = 'domekitchen-linux';
const PLANNED: readonly Call[] = [
    call('accounts.sign-out', { account: 'github', on: ON }),
    call('automations.remove', { label: 'com.example.sync', on: ON }),
    call('devices.forget', { device: 'mac-mini-old' }),
    call('devices.link', { name: 'mini' }),
    call('extensions.off', { extension: 'storage', on: ON }),
    call('extensions.on', { extension: 'storage', on: ON }),
    call('extensions.unset', { extension: 'storage', on: ON }),
    call('plugins.update', { on: ON, plugin: '@spwn/node' }),
    call('ports.unshare', { on: ON, port: '3000' }),
    call('servers.enable', { machine: ON }),
    call('storage.free', { device: ON }),
    call('storage.move', { on: ON, plugin: 'npm' }),
];
const CHANGED = 'It changed since it was shown. Nothing was done.';
const changed: Ran = { again: { changed: true }, kind: 'refused', said: CHANGED };
const done: Ran = { kind: 'done', said: 'Done' };

// value: an act reviewed, asked and sent, over plans that come in turn, each by its mark or as why it does not come,
// value: and over what each sending becomes.
async function acting(
    about: Call,
    plans: readonly (Error | string)[],
    became: readonly Ran[],
    yeses = 2,
) {
    const [asked, sent]: [Act[], Call[]] = [[], []];
    let read = 0;
    const plan: NonNullable<Fleet['plan']> = async () => {
        const next = plans[read++] ?? new Error('No more plans.');
        if (next instanceof Error) {
            throw next;
        }
        return await Promise.resolve({ mark: next, steps: [`Take ${next}`] });
    };
    const source = {
        built: () => true,
        plan,
        run: async (one: Call) => {
            sent.push(one);
            return await Promise.resolve(became[sent.length - 1] ?? done);
        },
    };
    const { ask, run } = knowing({
        ask: async (act) => {
            asked.push(act);
            const yes =
                act.typed === undefined
                    ? ({ kind: 'yes' } as const)
                    : ({ kind: 'typed', name: act.typed } as const);
            return await Promise.resolve(asked.length > yeses ? undefined : yes);
        },
        source,
        tell: () => undefined,
        view: () => engine,
    });
    const act = await reviewed(about, engine, source);
    if (act === undefined) {
        throw new Error('no question');
    }
    const end = await run(act.call, (await ask(act)) ?? { kind: 'yes' });
    return { asked, end, marks: sent.map((one) => one.shown?.mark), run, sent };
}

describe('replanned', () => {
    test.each(PLANNED)('$name leaves once, with the mark of the plan it showed', async (about) => {
        // Given - a plan, and an engine that does it
        const { asked, end, marks } = await acting(about, ['a'], [done]);

        // Then - one question, one act
        expect([asked.length, marks, end]).toStrictEqual([1, ['a'], done]);
    });

    test.each(PLANNED)('$name that changed is asked again with its new plan', async (about) => {
        // Given - an engine that refuses the first mark, and another plan since
        const { asked, end, marks } = await acting(about, ['a', 'b'], [changed, done]);

        // Then - the second question says so, shows the new plan openly, asks the same name, and sends its own mark
        expect([asked[1]?.body, asked[1]?.consequences]).toStrictEqual([
            CHANGED,
            [{ text: 'Take b' }],
        ]);
        expect(asked[1]?.typed).toBe(asked[0]?.typed);
        expect([marks, end]).toStrictEqual([['a', 'b'], done]);
    });

    test.each(PLANNED)(
        '$name that changed ends there when it is not said yes again',
        async (about) => {
            // Given - a second question left
            const { end, marks } = await acting(about, ['a', 'b'], [changed], 1);

            // Then - one sending, which did nothing
            expect([marks, end]).toStrictEqual([['a'], { kind: 'refused', said: CHANGED }]);
        },
    );

    test('a new plan that cannot be read asks nothing and says why', async () => {
        // Given - each act that changed, and no plan since
        const ends = await Promise.all(
            PLANNED.map(async (about) => {
                const { asked, end } = await acting(
                    about,
                    ['a', new Error('It did not answer.')],
                    [changed],
                );
                return [asked.length, end];
            }),
        );

        // Then - one question each, and the reason
        expect(ends).toStrictEqual(
            PLANNED.map(() => [1, { kind: 'refused', said: `${CHANGED} It did not answer.` }]),
        );
    });

    test.each(PLANNED)('$name is never sent without a plan shown', async (about) => {
        // Given - the guard, and the act with no mark
        const { run, sent } = await acting(about, ['a'], [done]);
        const end = await run(about, { kind: 'yes' });

        // Then - nothing more left
        expect([sent.length, end.kind]).toStrictEqual([1, 'refused']);
    });
});
