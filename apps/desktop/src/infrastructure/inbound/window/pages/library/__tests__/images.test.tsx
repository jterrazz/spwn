import { button, complementary, component, content, field, within } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Image } from '../../../../../../application/fleet/model.ts';
import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import {
    changed,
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

type Row = {
    readonly doubt?: string;
    readonly name: string;
    readonly repair?: string;
    readonly state: string;
    readonly unproved?: string;
    readonly way?: object;
};

const LEFT =
    'If nothing of yours is in build-dev, run `spwn images delete build-dev --confirm build-dev`. It removes that guest alone. Your images and machines stay.';

const BUILT = {
    name: 'build-dev',
    repair: LEFT,
    state: 'interrupted',
    way: { act: 'delete', image: 'build-dev' },
};

const imagesOf = (...images: Row[]) => ({
    answer: { images: images.map((one) => ({ system: '', ...one })) },
});
const listed = (...images: Row[]) => line(imagesOf(...images));

const copied = (act: string, image: string) =>
    listed({ name: 'next-macos', state: 'interrupted', way: { act, image } });

// value: the window at an address, on an engine that answers later and whose acts are wired.
function windowAt(hash: string) {
    globalThis.history.replaceState(null, '', hash);
    const engine = holding();
    const fleet = engineFleet({ acts: actsOf(), timer: clock(), transport: engine.transport });
    heard(fleet.devices);
    engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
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
            tell('images.list', listed(BUILT));
            await visitor.see(content('Unfinished build of dev'));
            const cell = document.querySelector('.way[colspan]');
            row.push(
                cell?.querySelector('.note')?.firstChild?.textContent ?? undefined,
                cell?.querySelector('details .mono')?.textContent,
            );
            await visitor.click(button('Delete…'));
            again('images.list', listed(BUILT));
            await visitor.see(content('Delete the unfinished build of dev?'));
            seen.push(document.querySelector('#ovl')?.textContent ?? '');
            again('images.list', listed(BUILT));
            await visitor.fill(field('Type build-dev to confirm'), 'build-dev');
            await visitor.click(button('Delete', { exact: true }));
            tell('images.delete', line({ answer: { name: 'build-dev' } }));
            await visitor.see(within(complementary('Action result'), content('Deleted build-dev')));
            await changed(engine, 'images.list', imagesOf({ name: 'dev', state: 'here' }));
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
        let offered = '';
        await component.render(drawn, async (visitor) => {
            tell('images.list', copied('finish', 'macos'));
            await visitor.click(button('Finish…'));
            offered = page();
            await visitor.see(content('Finish updating macos?'));
            tell('images.list', copied('finish', 'macos'));
            await visitor.click(button('Finish', { exact: true }));
        });

        // Then - the image is updated, by its own name
        expect(offered).not.toContain('Delete…');
        expect(engine.of('images.update')[0]).toMatchObject({ input: { image: 'macos' } });
    });

    test('an image still open to the public password says so, and is built again by its button', async () => {
        // Given - an image that is here, built before its password was proved closed
        const { drawn, engine, tell } = windowAt('#/library/images');
        const open = listed({
            name: 'dev',
            repair: 'The public password of its base may still open it.',
            state: 'here',
            way: { act: 'again', image: 'dev' },
        });
        let shown = '';
        await component.render(drawn, async (visitor) => {
            tell('images.list', open);
            await visitor.see(button('Update…'));
            shown = page();
            await visitor.click(button('Update…'));
            tell('images.list', open);
            await visitor.click(button('Update', { exact: true }));
        });

        // Then - the row says why, never that it was cut short, and the image alone is made again
        expect(shown).toContain('The public password of its base may still open it.');
        expect(shown).not.toContain('cut short');
        expect(engine.of('images.update')[0]).toMatchObject({ input: { image: 'dev' } });
        expect(engine.of('images.delete')).toHaveLength(0);
    });

    test('a copy that became whole since the list was read is shown so, never deleted', async () => {
        // Given - a copy the list says to delete, whole by the time its button is pressed
        const { again, drawn, engine, tell } = windowAt('#/library/images');
        let asked = '';
        await component.render(drawn, async (visitor) => {
            tell('images.list', copied('delete', 'next-macos'));
            await visitor.click(button('Delete…'));
            again('images.list', copied('finish', 'macos'));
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
            tell('images.list', listed(BUILT));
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
        expect(drawnNow.match(/Unfinished build/gu)).toHaveLength(1);
        expect(dimmed).toBe(false);
        expect(tone).toBe('off');
        expect(engine.of('images.delete')).toHaveLength(0);
    });

    test('a list that could not be read again is drawn as old, and can be asked once more', async () => {
        // Given - a list whose second reading fails at the press
        const { again, drawn, engine, tell } = windowAt('#/library/images');
        const left = listed(BUILT);
        const dimmed: boolean[] = [];
        let [title, dated]: (null | string | undefined)[] = [];
        const old = () => dimmed.push(document.querySelector('.tscroll.kept') !== null);
        await component.render(drawn, async (visitor) => {
            tell('images.list', left);
            await visitor.click(button('Delete…'));
            again('images.list', line({ failure: { code: 'image.host-failed', when: 'no' } }));
            await visitor.see(content('The images could not be read again. Nothing was deleted.'));
            old();
            title = document.querySelector('.ph')?.textContent;
            await visitor.click(button('Try again'));
            old();
            dated = document.querySelector('.ph')?.textContent;
            again('images.list', left);
            await visitor.gone(content('As of', { exact: false }));
            old();
        });

        // Then - old and dated under the title while unread and while asked again, and fresh once read
        expect(title).toMatch(/^LibraryAs of \d\d:\d\d$/u);
        expect(dated).toMatch(/^LibraryAs of \d\d:\d\d$/u);
        expect(dimmed).toStrictEqual([true, true, false]);
        expect(engine.of('images.delete')).toHaveLength(0);
    });

    test('a guest whose maker is unknown is deleted only by the name typed under that sentence', async () => {
        // Given - a build guest the engine cannot tell the maker of
        const { again, drawn, engine, tell } = windowAt('#/library/images');
        const doubt = 'doubt:0123456789abcdef';
        const rows = listed({ ...BUILT, doubt, unproved: 'unkept' });
        let shown = '';
        await component.render(drawn, async (visitor) => {
            tell('images.list', rows);
            await visitor.see(button('Delete…'));
            shown = page();
            await visitor.click(button('Delete…'));
            again('images.list', rows);
            await visitor.see(content('Spwn cannot be sure it made', { exact: false }));
            again('images.list', rows);
            await visitor.fill(field('Type build-dev to confirm'), 'build-dev');
            await visitor.click(button('Delete', { exact: true }));
        });

        // Then - the row said it before the press, and the name goes with the mark of that doubt
        expect(shown).toContain('Spwn cannot be sure it made this one.');
        expect(engine.of('images.delete')).toMatchObject([
            { input: {}, word: { seen: doubt, typed: 'build-dev' } },
        ]);
    });

    test.each([
        ['next-macos', 'macos-xcode'],
        ['next-macos', 'next-macos'],
        ['macos', 'macos-xcode'],
    ])('a row %s whose way names %s has no button', (name, named) => {
        // Given - a way that would finish another image than the row's own
        const way = { act: 'finish' as const, image: named };
        const image = { name, size: UNSERVED, state: 'interrupted', system: '', usedBy: UNSERVED };

        // Then - the sentence alone
        expect(wayOutOf({ ...image, state: 'interrupted', way })).toBeUndefined();
    });

    test('a row with a sentence and no way is not Spwn’s: the sentence alone', () => {
        // Given - a guest the engine only describes
        const image = { name: 'build-dev', size: UNSERVED, system: '', usedBy: UNSERVED };

        // Then - no button, whatever its sentence says
        expect(wayOutOf({ ...image, repair: LEFT, state: 'interrupted' })).toBeUndefined();
    });

    test('on a phone the name of an image is in sight beside the button that deletes it', async () => {
        // Given - a list with a guest to delete, at the width of a phone
        const { drawn, tell } = windowAt('#/library/images');
        const boxes: (DOMRect | undefined)[] = [];
        await component.viewport({ height: 844, width: 390 }).render(drawn, async (visitor) => {
            tell('images.list', listed({ name: 'macos', state: 'here' }, BUILT));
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

    test('an image that cannot be read again is not updated, and its person sees why', async () => {
        // Given - an update whose image the engine cannot say once its question is open
        const { drawn, engine, tell } = windowAt('#/library/images');
        let said: unknown;
        await component.render(drawn, async (visitor) => {
            tell('images.list', listed({ name: 'macos', state: 'older' }));
            await visitor.click(button('Update…'));
            await visitor.see(content('Update macos?'));
            tell(
                'images.list',
                line({ failure: { code: 'image.host-failed', when: 'no answer' } }),
            );
            await visitor.click(button('Update', { exact: true }));
            await visitor.see(button('Dismiss'));
            said = document.querySelector('.act-result span')?.textContent;
        });

        // Then - drawn, not only read aloud, and nothing sent
        expect(said).toBe('The image could not be read again. Nothing changed.');
        expect(engine.of('images.update')).toHaveLength(0);
    });

    test('no room leads to the deletion of the image, which says what it risks', async () => {
        // Given - an update refused for want of room
        const { drawn, engine, tell } = windowAt('#/library/images');
        let question = '';
        await component.render(drawn, async (visitor) => {
            tell('images.list', listed({ name: 'macos', state: 'older' }));
            await visitor.click(button('Update…'));
            await visitor.see(content('Update macos?'));
            tell('images.list', listed({ name: 'macos', state: 'older' }));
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
        expect(stateOf(left)).toStrictEqual(['warn', 'Unfinished build']);
        expect(systemOf(left)).toStrictEqual({ known: false, said: '' });
        expect(systemOf(left, [dev])).toStrictEqual({ known: true, said: 'Linux' });
    });
});
