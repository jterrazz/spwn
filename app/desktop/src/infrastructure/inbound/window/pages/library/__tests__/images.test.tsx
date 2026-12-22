import { button, complementary, component, content, field, within } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Image } from '../../../../../../application/fleet/model.ts';
import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import {
    clock,
    FLEET,
    heard,
    holding,
    line,
} from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { engineFleet } from '../../../../../outbound/engine/fleet/fleet.ts';
import { actsOf } from '../../../../../outbound/engine/watched.ts';
import { NOW } from '../../../overlays/__tests__/world.ts';
import { Overlaid } from '../../../overlays/overlaid.tsx';
import { module as machines } from '../../machines/page.tsx';
import { wayOutOf } from '../images.tsx';
import { module } from '../page.tsx';
import { stateOf } from '../state.ts';
import { systemOf } from '../systems.ts';

type Row = { readonly name: string; readonly repair?: string; readonly state: string };

const LEFT =
    'If nothing of yours is in build-dev, run `spwn images delete build-dev --confirm build-dev`. It removes that guest alone. Your images and machines stay.';

const listed = (...images: Row[]) =>
    line({ answer: { images: images.map((one) => ({ system: '', ...one })) } });

const copied = (repair: string) => listed({ name: 'next-macos', repair, state: 'interrupted' });

// value: the window at an address, on an engine that answers later and whose acts are wired.
function windowAt(hash: string) {
    globalThis.history.replaceState(null, '', hash);
    const engine = holding();
    const fleet = engineFleet({ acts: actsOf(), timer: clock(), transport: engine.transport });
    heard(fleet.devices);
    engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
    engine.of('devices.list')[0]?.tell(line({ answer: { devices: [] } }));
    const drawn = <Overlaid clock={() => NOW} fleet={fleet} pages={[machines, module]} tabs={[]} />;
    function tell(call: string, said: ReturnType<typeof line>) {
        for (const one of engine.of(call)) {
            one.tell(said);
        }
    }
    const again = (call: string, said: ReturnType<typeof line>) => {
        engine.of(call).at(-1)?.tell(said);
    };
    return { again, drawn, engine, tell };
}

const page = () => document.querySelector('main')?.textContent ?? '';

describe('images', () => {
    test('what a build left says its way out, and its button deletes it alone', async () => {
        // Given - the guest an interrupted build left
        const { again, drawn, engine, tell } = windowAt('#/library/images');
        const seen: string[] = [];
        const row: (string | undefined)[] = [];
        await component.render(drawn, async (visitor) => {
            tell('images.list', listed({ name: 'build-dev', repair: LEFT, state: 'interrupted' }));
            await visitor.see(content('Unfinished build of dev'));
            const cell = document.querySelector('.way[colspan]');
            row.push(
                cell?.querySelector('.note')?.firstChild?.textContent ?? undefined,
                cell?.querySelector('details .mono')?.textContent,
            );
            await visitor.click(button('Delete…'));
            again('images.list', listed({ name: 'build-dev', repair: LEFT, state: 'interrupted' }));
            await visitor.see(content('Delete the unfinished build of dev?'));
            seen.push(document.querySelector('#ovl')?.textContent ?? '');
            await visitor.fill(field('Type build-dev to confirm'), 'build-dev');
            await visitor.click(button('Delete', { exact: true }));
            tell('images.delete', line({ answer: { name: 'build-dev' } }));
            await visitor.see(within(complementary('Action result'), content('Deleted build-dev')));
            tell('images.list', listed({ name: 'dev', state: 'here' }));
            await visitor.see(content('On this device'));
            seen.push(page());
        });

        // Then - the question says what goes, one deletion was asked, and the row left
        expect(row).toStrictEqual([
            'Check that nothing of yours is in it, then delete it. Your images and machines stay.',
            'spwn images delete build-dev --confirm build-dev',
        ]);
        expect(seen[0]).toContain('Check that nothing of yours is in it.');
        expect(engine.of('images.delete').map((one) => one.input)).toStrictEqual([{}]);
        expect(seen[1]).not.toContain('Unfinished');
    });

    test('a whole copy is finished, never deleted', async () => {
        // Given - an update interrupted after its new copy was whole
        const { drawn, engine, tell } = windowAt('#/library/images');
        const repair = 'Run `spwn images update macos`, which finishes it.';
        let offered = '';
        await component.render(drawn, async (visitor) => {
            tell('images.list', listed({ name: 'next-macos', repair, state: 'interrupted' }));
            await visitor.click(button('Finish…'));
            offered = page();
            await visitor.see(content('Finish updating macos?'));
            await visitor.click(button('Finish', { exact: true }));
        });

        // Then - the image is updated, by its own name
        expect(offered).not.toContain('Delete…');
        expect(engine.of('images.update')[0]).toMatchObject({ input: { image: 'macos' } });
    });

    test('a copy that became whole since the list was read is shown so, never deleted', async () => {
        // Given - a copy the list says to delete, whole by the time its button is pressed
        const { again, drawn, engine, tell } = windowAt('#/library/images');
        const half = 'Run `spwn images delete next-macos --confirm next-macos`.';
        const whole = 'Run `spwn images update macos`, which finishes it.';
        let asked = '';
        await component.render(drawn, async (visitor) => {
            tell('images.list', copied(half));
            await visitor.click(button('Delete…'));
            again('images.list', copied(whole));
            await visitor.see(button('Finish…'));
            asked = document.querySelector('#ovl')?.textContent ?? '';
        });

        // Then - no question of a deletion opened
        expect(asked).not.toContain('Delete');
        expect(page()).not.toContain('Delete…');
        expect(page()).toContain(
            'New copy of macos changed since it was listed. Nothing was deleted.',
        );
        expect(engine.of('images.delete')).toHaveLength(0);
    });

    test('a row that is gone at the press says that nothing is left to do', async () => {
        // Given - what a build left, deleted from a terminal since the list was read
        const { again, drawn, engine, tell } = windowAt('#/library/images');
        let [drawnNow, dimmed] = ['', true];
        let tone: null | string | undefined;
        await component.render(drawn, async (visitor) => {
            tell('images.list', listed({ name: 'build-dev', repair: LEFT, state: 'interrupted' }));
            await visitor.click(button('Delete…'));
            again('images.list', listed({ name: 'dev', state: 'here' }));
            await visitor.see(
                content(
                    'Unfinished build of dev is already gone. Nothing was deleted, and nothing is left to do.',
                ),
            );
            drawnNow = page();
            dimmed = document.querySelector('.tscroll.kept') !== null;
            tone = document.querySelector<HTMLElement>('.refusal .dot')?.dataset.tone;
        });

        // Then - no failure, the list just read, drawn as fresh, and no deletion asked
        expect(drawnNow).not.toContain('Interrupted');
        expect(dimmed).toBe(false);
        expect(tone).toBe('off');
        expect(engine.of('images.delete')).toHaveLength(0);
    });

    test('a list that could not be read again is drawn as old, and can be asked once more', async () => {
        // Given - a list whose second reading fails at the press
        const { again, drawn, engine, tell } = windowAt('#/library/images');
        const left = listed({ name: 'build-dev', repair: LEFT, state: 'interrupted' });
        const dimmed: boolean[] = [];
        let title: null | string | undefined = '';
        const old = () => dimmed.push(document.querySelector('.tscroll.kept') !== null);
        await component.render(drawn, async (visitor) => {
            tell('images.list', left);
            await visitor.click(button('Delete…'));
            again('images.list', line({ failure: { code: 'image.host-failed', when: 'no' } }));
            await visitor.see(content('The images could not be read again. Nothing was deleted.'));
            old();
            title = document.querySelector('.sxh')?.textContent;
            await visitor.click(button('Try again'));
            again('images.list', left);
            await visitor.gone(content('Nothing was deleted.', { exact: false }));
            old();
        });

        // Then - old while unread, dated on the line of its title, and fresh once read
        expect(title).toMatch(/^System imagesLast read \d+\ss ago$/u);
        expect(dimmed).toStrictEqual([true, false]);
        expect(engine.of('images.delete')).toHaveLength(0);
    });

    test('a guest whose maker is unknown is deleted only by the name typed under that sentence', async () => {
        // Given - a build guest the engine cannot tell the maker of
        const { again, drawn, engine, tell } = windowAt('#/library/images');
        const rows = line({
            answer: {
                images: [
                    {
                        name: 'build-dev',
                        repair: LEFT,
                        state: 'interrupted',
                        system: '',
                        unproved: 'unkept',
                    },
                ],
            },
        });
        let shown = '';
        await component.render(drawn, async (visitor) => {
            tell('images.list', rows);
            await visitor.see(button('Delete…'));
            shown = page();
            await visitor.click(button('Delete…'));
            again('images.list', rows);
            await visitor.see(
                content('Spwn cannot tell whether it made this one.', { exact: false }),
            );
            await visitor.fill(field('Type build-dev to confirm'), 'build-dev');
            await visitor.click(button('Delete', { exact: true }));
        });

        // Then - the row said it before the press, and the name goes as the word and as the answer to the doubt
        expect(shown).toContain('Spwn cannot tell whether it made this one.');
        expect(engine.of('images.delete')).toMatchObject([
            { input: { unproved: 'build-dev' }, word: { typed: 'build-dev' } },
        ]);
    });

    test.each([
        ['next-macos', 'macos-xcode'],
        ['next-macos', 'next-macos'],
        ['macos', 'macos-xcode'],
    ])('a row %s whose sentence names %s has no button', (name, named) => {
        // Given - a sentence that would finish another image than the row's own
        const repair = `Run \`spwn images update ${named}\`, which finishes it.`;
        const image = { name, size: UNSERVED, state: 'interrupted', system: '', usedBy: UNSERVED };

        // Then - the sentence alone
        expect(wayOutOf({ ...image, repair, state: 'interrupted' })).toBeUndefined();
    });

    test('a copy whose maker is unknown is never put in place, only deleted by its own name', () => {
        // Given - a sentence that would finish it
        const image = { name: 'next-macos', size: UNSERVED, system: '', usedBy: UNSERVED };
        const repair = 'Run `spwn images update macos`, which finishes it.';
        const way = wayOutOf({ ...image, repair, state: 'interrupted', unproved: true });

        // Then - the deletion of that copy, with the doubt said
        expect(way?.verb).toBe('Delete…');
        expect(way?.call).toStrictEqual({
            inputs: { image: 'next-macos' },
            name: 'images.delete',
            unproved: true,
        });
    });

    test('on a phone the name of an image is in sight beside the button that deletes it', async () => {
        // Given - a list with a guest to delete, at the width of a phone
        const { drawn, tell } = windowAt('#/library/images');
        const boxes: (DOMRect | undefined)[] = [];
        await component.viewport({ height: 844, width: 390 }).render(drawn, async (visitor) => {
            const left = { name: 'build-dev', repair: LEFT, state: 'interrupted' };
            tell('images.list', listed({ name: 'macos', state: 'here' }, left));
            await visitor.see(button('Delete…'));
            const verb = document.querySelector('main .tbl .btn');
            verb?.scrollIntoView({ inline: 'nearest' });
            const row = verb?.closest('tr');
            boxes.push(
                row?.querySelector('td')?.getBoundingClientRect(),
                verb?.getBoundingClientRect(),
                verb?.closest('.tscroll')?.getBoundingClientRect(),
            );
        });

        // Then - both are whole in the page, with the button in view
        const [name, verb, list] = boxes;
        expect(name?.left).toBeGreaterThanOrEqual(list?.left ?? Infinity);
        expect(verb?.right).toBeLessThanOrEqual(list?.right ?? 0);
        expect(name?.right).toBeLessThanOrEqual(verb?.left ?? 0);
    });

    test('no room leads to the deletion of the image, which says what it risks', async () => {
        // Given - an update refused for want of room
        const { drawn, engine, tell } = windowAt('#/library/images');
        let question = '';
        await component.render(drawn, async (visitor) => {
            tell('images.list', listed({ name: 'macos', state: 'older' }));
            await visitor.click(button('Update…'));
            await visitor.click(button('Update', { exact: true }));
            tell(
                'images.update',
                line({
                    failure: {
                        code: 'image.no-room',
                        subject: 'up to 60 GB beside it, and 41 GB are free',
                        when: 'no room',
                    },
                }),
            );
            await visitor.click(button('Delete the image first…'));
            tell('images.list', listed({ name: 'macos', state: 'older' }));
            await visitor.see(content('Delete macos?'));
            question = document.querySelector('#ovl')?.textContent ?? '';
        });

        // Then - nothing is deleted before the name is typed
        expect(question).toContain('no image is left.');
        expect(engine.of('images.delete')).toHaveLength(0);
    });

    test('a missing system stays unknown even for a local image', () => {
        // Given - an image whose system the source does not say yet, and one that says it
        const unbuilt: Image = { name: 'webdev', size: 38, state: 'here', system: '', usedBy: [] };
        const built: Image = { ...unbuilt, system: 'darwin' };

        // Then - the words, and whether they are the system itself
        expect(systemOf(unbuilt)).toStrictEqual({ known: false, said: 'Unknown' });
        expect(systemOf(built)).toStrictEqual({ known: true, said: 'macOS' });
    });

    test.each([[UNSERVED], [[]], [['dev']]])('a doubt is never green, used by %j', (usedBy) => {
        // Given - an image on this Mac that Spwn may not have made
        const image: Image = {
            name: 'macos',
            size: UNSERVED,
            state: 'here',
            system: 'darwin',
            unproved: true,
            usedBy,
        };

        // Then - it is said beside the state, in amber
        expect(stateOf(image)).toStrictEqual(['warn', 'On this device, not proved']);
        expect(stateOf({ ...image, state: 'older' })).toStrictEqual(['warn', 'Out of date']);
    });

    test('the guest an interrupted build left is said as that, never as an image on this device', () => {
        // Given - a leftover as the engine lists it
        const left: Image = {
            name: 'build-dev',
            size: UNSERVED,
            state: 'interrupted',
            system: '',
            usedBy: UNSERVED,
        };

        const dev: Image = { ...left, name: 'dev', state: 'here', system: 'linux' };

        // Then - its own words, and the system of its image or none
        expect(stateOf(left)).toStrictEqual(['warn', 'Interrupted']);
        expect(systemOf(left)).toStrictEqual({ known: false, said: '' });
        expect(systemOf(left, [dev])).toStrictEqual({ known: true, said: 'Linux' });
    });
});
