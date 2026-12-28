import { settled } from '@spwn/test/double';

import { mark } from '../../../../../engine/__tests__/extensiontest/home.ts';
import { recordedOf } from '../../../../../extension/filed.ts';
import type { Carried, Prepared } from '../../../../../extension/key.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import type { Step } from '../../../../../kernel/step/step.ts';
import { Block } from '../../../../../plugin/block.ts';
import { Effect } from '../../../../../plugin/plugin.ts';
import {
    doorOf,
    fails,
    motd,
    overwrite,
    painted,
    read,
    seed,
    wallpaper,
} from '../../../__tests__/setting/proofs.ts';
import { Store } from '../../../__tests__/setting/shelf.adapter.ts';
import { over } from '../../../composition.ts';

const root = async () => await Promise.reject(new Error('no root'));

type Outcome = {
    readonly did: readonly Carried[] | undefined;
    readonly kept: readonly [string, boolean];
    readonly text: string;
    readonly why: string | undefined;
};

function fixture() {
    const home = seed({ '.motd': 'outside\n' });
    const store = new Store({ name: 'timezone', values: [] });
    const part = over(store, store, doorOf(home), [motd, wallpaper]);
    const dev = painted('dev', part);
    const prepare = part.keys?.[0]?.prepare;
    if (!prepare) {
        throw new Error('missing settings key');
    }
    const plan = async (name: string, value?: string) =>
        await prepare(
            background(),
            dev,
            JSON.stringify({ [name]: value }),
            value === undefined ? [name] : [],
        );
    const set = async (name: string, value: string) =>
        await dev.command('settings', 'set', '--on', 'dev', name, value);
    // value: each plan carried in turn: the steps that ran, why it stopped, and what is kept after it.
    const outcomes = async (name: string, plans: readonly Prepared[]) => {
        const all: Outcome[] = [];
        for (const prepared of plans) {
            const [did, stopped] = (await prepared.carry?.(background(), root)) ?? [];
            const kept = await store.get('dev', name);
            all.push({ did, kept, text: read(home, '.motd')[0], why: stopped?.message });
        }
        return all;
    };
    return { dev, home, outcomes, plan, set, store };
}

function fieldsOf(step: Step | undefined): string {
    return JSON.stringify([step?.does(), step?.run(), step?.files(), step?.unknown()]);
}

describe('reviewed', () => {
    afterEach(settled);

    test('a direct set waits for a prepared removal to finish committing', async () => {
        // Given - the removal has reached the value store but has not committed
        const entered = Promise.withResolvers<undefined>();
        const release = Promise.withResolvers<undefined>();
        const store = new Store({ name: 'timezone', values: [] });
        await store.set('dev', 'timezone', 'old');
        const part = over(
            store,
            {
                all: store.all,
                get: store.get,
                set: store.set,
                unset: async (machine, name) => {
                    entered.resolve(undefined);
                    await release.promise;
                    await store.unset(machine, name);
                },
            },
            undefined,
            [],
        );
        const dev = painted('dev', part);
        const lab = painted('lab', part);
        const remove = await part.keys?.[0]?.prepare?.(background(), dev, '{}', ['timezone']);
        const removing = remove?.carry?.(background(), root);
        await entered.promise;
        const setting = dev.command('settings', 'set', '--on', 'dev', 'timezone', 'new');
        await lab.command('settings', 'set', '--on', 'lab', 'timezone', 'other');
        const during = await store.get('dev', 'timezone');
        release.resolve(undefined);
        const [result, [exit]] = await Promise.all([removing, setting]);

        // Then - only the affected machine waited and the owner's later choice survives
        expect([
            during,
            result?.[1],
            exit,
            await store.get('dev', 'timezone'),
            await store.get('lab', 'timezone'),
        ]).toStrictEqual([['old', true], undefined, 0, ['new', true], ['other', true]]);
    });

    test.each(['timezone', 'motd', 'wallpaper'])(
        'replacement and removal of %s refuse a later direct set',
        async (name) => {
            // Given - the setting changes after both plans were prepared
            const { dev, home, outcomes, plan, set, store } = fixture();
            await store.set('dev', name, 'old');
            if (name === 'motd') {
                overwrite(
                    home,
                    '.motd',
                    '# >>> spwn setting motd >>>\nold\n# <<< spwn setting motd <<<\n',
                );
            }
            const replace = await plan(name, 'planned');
            const remove = await plan(name);
            const [exit] = await set(name, 'blue');
            const text = read(home, '.motd')[0];
            const ran = [...dev.ran];
            const after = await outcomes(name, [remove, replace]);

            // Then - neither prepared operation touches the new choice
            const why = `settings.not-applied: ${name}: its value changed since the plan was made`;
            const refused: Outcome = { did: [], kept: ['blue', true], text, why };
            expect([exit, after, dev.ran]).toStrictEqual([0, [refused, refused], ran]);
        },
    );

    test('a new setting and a direct unset both invalidate reviewed ownership', async () => {
        // Given - absence and a held value both changed after review
        const { dev, store, plan, set } = fixture();
        const first = await plan('timezone', 'utc');
        await set('timezone', 'local');
        const next = await plan('timezone', 'paris');
        const absent = await first.carry?.(background(), root);
        const before = await store.get('dev', 'timezone');
        await dev.command('settings', 'unset', '--on', 'dev', 'timezone', '--yes');
        const held = await next.carry?.(background(), root);

        // Then - neither case overwrites the owner's choice
        expect([absent?.[0], before, held?.[0], await store.get('dev', 'timezone')]).toStrictEqual([
            [],
            ['local', true],
            [],
            ['', false],
        ]);
    });

    test.each([
        ['edit', 'settings.not-applied', 'settings.owners-block'],
        ['delete', 'settings.not-applied', 'settings.deleted-block'],
        ['target', 'settings.not-applied', 'settings.not-applied'],
    ] as const)(
        'a file change after review refuses both writes for %s',
        async (kind, removal, replacement) => {
            // Given - the owner changes the reviewed file without changing the saved value
            const { home, outcomes, plan, set } = fixture();
            await set('motd', 'old');
            const replace = await plan('motd', 'target');
            const remove = await plan('motd');
            const old = read(home, '.motd')[0];
            const text = kind === 'delete' ? 'outside\n' : old.replace('old', kind);
            overwrite(home, '.motd', text);
            const after = await outcomes('motd', [remove, replace]);

            // Then - even an edit to the target text cannot silently transfer ownership
            expect(after.map((one) => ({ ...one, why: one.why?.split(':')[0] }))).toStrictEqual(
                [removal, replacement].map((why): Outcome => ({
                    did: [],
                    kept: ['old', true],
                    text,
                    why,
                })),
            );
        },
    );

    test('two settings of one file both land, and an edit outside their blocks is kept', async () => {
        // Given - one plan for two blocks of a file, and a line the owner adds after the review
        const home = seed({ '.motd': 'outside' });
        const store = new Store();
        const other = new Effect({
            blocks: (value) => [
                new Block({ comment: '#', file: '.motd', lines: [value], mode: 0o600 }),
            ],
            name: 'other',
            summary: 'More words.',
        });
        const part = over(store, store, doorOf(home), [motd, other]);
        const dev = painted('dev', part);
        const prepare = part.keys?.[0]?.prepare;
        const both = await prepare?.(background(), dev, '{"motd":"one","other":"two"}', []);
        overwrite(home, '.motd', 'outside\nmore\n');
        const landed = await both?.carry?.(background(), root);
        const after = read(home, '.motd')[0];
        const back = await prepare?.(background(), dev, '{}', ['motd', 'other']);
        const taken = await back?.carry?.(background(), root);

        // Then - only the reviewed blocks came and went
        expect([landed?.[1], taken?.[1], read(home, '.motd')[0]]).toStrictEqual([
            undefined,
            undefined,
            'outside\nmore\n',
        ]);
        expect(after).toBe(
            'outside\nmore\n# >>> spwn setting motd >>>\none\n# <<< spwn setting motd <<<\n# >>> spwn setting other >>>\ntwo\n# <<< spwn setting other <<<\n',
        );
    });

    test.each(['large', 'unsafe'])(
        'a %s setting keeps its argument private and binds the reviewed edit',
        async (kind) => {
            // Given - a value withheld from the hunk and a different value with the same reason
            const { home, outcomes, plan } = fixture();
            const value = `withheld-words${kind === 'large' ? 'x'.repeat(4096) : '\u202E'}`;
            const prepared = await plan('motd', value);
            const other = await plan('motd', `${value}x`);
            const [landed] = await outcomes('motd', [prepared]);
            const removal = await plan('motd');
            const [taken] = await outcomes('motd', [removal]);
            const [step] = prepared.steps;
            const back = removal.removes[0]?.steps[0];
            const shown = [
                fieldsOf(step),
                fieldsOf(back),
                JSON.stringify([landed?.did, taken?.did]),
            ];

            // Then - every field used by the presenters and history is bounded, but the original landed
            expect(step?.does()).not.toBe(other.steps[0]?.does());
            expect([
                landed?.why,
                landed?.kept,
                taken?.why,
                read(home, '.motd')[0],
                recordedOf(prepared),
            ]).toStrictEqual([undefined, [value, true], undefined, 'outside\n', '{"motd":""}']);
            expect(landed?.text).toContain(`\n${value}\n`);
            expect(shown.join('\n')).not.toContain('withheld-words');
            expect(Math.max(...shown.map((one) => one.length))).toBeLessThan(512);
        },
    );

    // invariant: a short value is guessed from its plain sum, so what binds a withheld one is the machine's mark of it.
    test('a withheld value is bound by the mark of its sum, and the sum is said nowhere', async () => {
        // Given - the step of a value that cannot be shown
        const { plan } = fixture();
        const prepared = await plan('motd', 'withheld-words\u202E');
        const [step] = prepared.steps;

        // When - the sum it is given, its words and what it says are read
        const sum = step?.input() ?? hold('', new Uint8Array());
        const hex = Buffer.from(sum.reveal() ?? []).toString('hex');
        const said = `${step?.does() ?? ''} ${step?.run().join(' ') ?? ''}`;

        // Then - they hold its mark alone
        expect([hex.length, sum.lasting()]).toStrictEqual([64, false]);
        expect(said).toEndWith(`(value withheld, mark ${mark(sum)})`);
        expect(said).not.toContain(hex.slice(0, 16));
    });

    test.each(['nul', 'size', 'marker', 'foreign'])(
        'a proposed block must remain readable after writing (%s)',
        async (kind) => {
            // Given - clean input and a value that would make the next read or undo fail
            const { home, store, plan, set } = fixture();
            await set('motd', 'old');
            const before = read(home, '.motd');
            const values = new Map([
                ['nul', 'a\u0000b'],
                ['size', 'é'.repeat(524_270)],
                ['marker', '# <<< spwn setting motd <<<'],
                ['foreign', '# >>> spwn setting key >>>'],
            ]);
            const value = values.get(kind) ?? '';
            const preview = await plan('motd', value)
                .then(() => '')
                .catch(fails);
            const [exit] = await set('motd', value);
            const [kept] = await store.get('dev', 'motd');

            // Then - both paths refuse before changing the home or the saved value
            expect([
                preview !== '',
                exit !== 0,
                read(home, '.motd')[0] === before[0],
                kept === 'old',
            ]).toStrictEqual([true, true, true, true]);
        },
    );

    test('a plan refuses text that UTF-8 cannot carry, which a direct call never hands over', async () => {
        // Given - half of a character, which a file would hold as another
        const { home, plan } = fixture();
        const refused = await plan('motd', '\uD800')
            .then(() => '')
            .catch(fails);

        // Then - the value is refused and the file is his
        expect([refused.split(':')[0], read(home, '.motd')[0]]).toStrictEqual([
            'settings.bad-value',
            'outside\n',
        ]);
    });
});
