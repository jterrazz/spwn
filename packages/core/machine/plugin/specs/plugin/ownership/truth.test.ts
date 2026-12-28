import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { bench, installing, recordOf, removal, updating } from '../../../__tests__/plugin/bench.ts';
import { mover } from '../../../__tests__/plugin/ownership/mover.adapter.ts';
import type { Side } from '../../../__tests__/plugin/ownership/mover.adapter.ts';
import { requirements, walk } from '../../../__tests__/plugin/ownership/walk.adapter.ts';
import { changed } from '../../../contract/documents.ts';

const context = background();
const sides: readonly Side[] = ['brew', 'cask'];
const older = 'it was there when this plugin was installed';
const names = { brew: 'jq', cask: 'zed' } as const;

function said(output: string): string {
    return (strict(output, changed).notices ?? []).join('\n');
}

afterEach(settled);

describe('truth', () => {
    test.each(sides)(
        'from %s, a copy the move installed but could not record is named, found again and taken back',
        async (from) => {
            // Given - the record of the new copy is refused once, after its install
            const one = await mover(from);
            let puts = 0;
            one.during((line) => {
                puts += Number(line === 'put');
                if (line === 'put' && puts === 2) {
                    one.failHere();
                }
            });

            // When - the move is asked, asked again, then the plugin is removed
            const [exit, , error] = await one.move();
            const [again, output] = await one.move();
            const [removed, answer] = await one.remove();

            // Then - the refusal names the copy beside, the retry knows it, and nothing calls it older than the plugin
            const copy = `${names[one.to]} by ${one.to}`;
            expect([exit === 0, again, removed]).toStrictEqual([false, 0, 0]);
            expect(error).toContain(`and ${copy} was installed beside it`);
            expect(said(output)).toContain(`found ${copy} again, which Spwn installed earlier`);
            expect(answer).not.toContain(older);
            expect([one.has(from), one.has(one.to)]).toStrictEqual([false, false]);
        },
    );

    test.each(sides)(
        'from %s, no failure of a move ever makes Spwn call its own copy older than the plugin',
        async (from) => {
            // Given - every call of a move that succeeds
            const healthy = await mover(from);
            healthy.failAt(0);
            await healthy.move();
            const count = healthy.calls.length;

            // When - everything fails from one call on, then the move is asked again and the plugin removed
            const told: string[] = [];
            for (let at = 1; at <= count; at += 1) {
                const one = await mover(from);
                one.failAt(at, true);
                await one.move();
                one.failAt(0);
                const [again, output] = await one.move();
                const [, answer] = await one.remove();
                const left = one.has(one.to) || one.has(from);
                const unsaid = left && !said(answer).includes('To remove it yourself, run');
                told.push(
                    ...(again === 0 ? [] : [`${String(at)}: the retry failed ${output}`]),
                    ...(answer.includes(older) ? [`${String(at)}: ${answer}`] : []),
                    ...(unsaid ? [`${String(at)}: left in silence ${answer}`] : []),
                );
            }

            // Then - each copy is taken back, or left with the words that say why and how to remove it
            expect(told).toStrictEqual([]);
        },
        60_000,
    );

    test.each(sides)(
        'from %s, a new copy the person removes before the old one goes keeps the old one and its record',
        async (from) => {
            // Given - the person removes the new copy as Homebrew is asked who needs the old one, or its receipt is read
            const one = await mover(from);
            const before = await recordOf(one.dev.shelf, context, one.tool);
            let puts = 0;
            one.during((line) => {
                puts += Number(line === 'put');
                if (puts === 2 && line !== 'put') {
                    one.take(one.to);
                }
            });

            // Then - the old copy stands, said untouched, and its record is as it was
            const [exit, , error] = await one.move();
            expect([exit, one.has(from), one.has(one.to)]).toStrictEqual([1, true, false]);
            expect(error).toContain(`the copy installed by ${from} is untouched`);
            expect(error).toContain('was removed meanwhile');
            const after = await recordOf(one.dev.shelf, context, one.tool);
            expect(after).toStrictEqual(before);
        },
    );

    // invariant: a removal forgets the record, so what an unfinished move left is met again as a copy of unknown origin.
    test.each(sides)(
        'from %s, a copy an unfinished move left is of unknown origin once the plugin was removed and installed again',
        async (from) => {
            // Given - a move cut as it records the new copy, then the plugin removed
            const one = await mover(from);
            let puts = 0;
            one.during((line) => {
                puts += Number(line === 'put');
                if (line === 'put' && puts === 2) {
                    one.failHere();
                }
            });
            const [cut] = await one.move();
            one.failAt(0);
            await one.remove();

            // When - it is installed again, then removed
            const [again] = await one.dev.command(...installing(one.tool));
            const [removed, output] = await one.remove();

            // Then - the copy stays, and nothing says it was there before Spwn
            expect([cut, again, removed, one.has(one.to)]).toStrictEqual([1, 0, 0, true]);
            expect(said(output)).not.toContain('before this plugin');
            expect(said(output)).toContain('Spwn does not know who installed it');
        },
    );

    test.each(sides)(
        'from %s, an old copy the person removes meanwhile is not said to be there',
        async (from) => {
            // Given - the person removes the old copy while the new one installs
            const one = await mover(from);
            one.during((line) => {
                if (line.includes(' install ')) {
                    one.take(from);
                }
            });

            // Then - the move did what was asked, and says the old copy was gone
            const [exit, output, error] = await one.move();
            expect([exit, error]).toStrictEqual([0, '']);
            expect(said(output)).toContain(`${names[from]} by ${from} was already gone`);
            const row = await recordOf(one.dev.shelf, context, one.tool);
            expect(row?.way).toBe(one.to);
        },
    );

    test.each(['apt', 'formula', 'cask'] as const)(
        'an update by the plugin that holds no receipt renews it where it is, for %s',
        async (by) => {
            // Given - two plugins name one package, and the second alone is updated
            const one = walk(by);
            const other = '@fleet/other';
            const [name = ''] = requirements(by);
            one.beside.set(other, one.file);
            await one.dev.command(...installing('@fleet/tool'));
            await one.dev.command(...installing(other));
            one.dev.archive.set(name, '1.1');
            const [updated] = await one.dev.command(...updating(other));

            // When - both leave, the one that brought it first
            const [first] = await one.dev.command(...removal('@fleet/tool'));
            const [second, output] = await one.dev.command(...removal(other));

            // Then - the package Spwn brought and updated is taken back
            expect([updated, first, second]).toStrictEqual([0, 0, 0]);
            expect(one.present(name)).toBe(false);
            expect(output).not.toContain('changed');
        },
    );

    test('a record that cannot say who installed a package leaves no other plugin saying it was there first', async () => {
        // Given - an install cut before its receipt, then a second plugin that names the same package
        const { dev, root, shelf } = bench();
        root.library.set('other', root.library.get('plain') ?? '');
        root.unsupervised = 'apt-get install -y -qq --no-remove plain=1.0';
        await dev.command(...installing('plain'));
        root.unsupervised = '';
        await dev.command(...installing('other'));

        // When - the first one leaves, then the second
        await dev.command(...removal('plain'));
        const row = await recordOf(shelf, context, 'other');
        const [, output] = await dev.command(...removal('other'));

        // Then - the last answer says Spwn does not know
        expect(row?.before).toStrictEqual([]);
        expect(said(output)).toContain('Spwn does not know who installed it');
    });
});
