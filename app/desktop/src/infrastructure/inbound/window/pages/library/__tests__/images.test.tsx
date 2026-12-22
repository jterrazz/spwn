import { button, component, content, field } from '@jterrazz/test';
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
import { stateOf, systemOf } from '../images.tsx';
import { module } from '../page.tsx';

type Row = { readonly name: string; readonly repair?: string; readonly state: string };

const LEFT =
    'If nothing of yours is in build-dev, run `spwn images delete build-dev --confirm build-dev`. It removes that guest alone. Your images and machines stay.';

const listed = (...images: Row[]) =>
    line({ answer: { images: images.map((one) => ({ system: '', ...one })) } });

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
    return { drawn, engine, tell };
}

const page = () => document.querySelector('main')?.textContent ?? '';

describe('images', () => {
    test('what a build left says its way out, and its button deletes it alone', async () => {
        // Given - the guest an interrupted build left
        const { drawn, engine, tell } = windowAt('#/library/images');
        const seen: string[] = [];
        const row: (string | undefined)[] = [];
        await component.render(drawn, async (visitor) => {
            tell('images.list', listed({ name: 'build-dev', repair: LEFT, state: 'interrupted' }));
            await visitor.see(content('Unfinished build of dev'));
            const cell = document.querySelector('.way[colspan]');
            row.push(
                cell?.firstChild?.textContent ?? undefined,
                cell?.querySelector('details .mono')?.textContent,
            );
            await visitor.click(button('Delete…'));
            await visitor.see(content('Delete the unfinished build of dev?'));
            seen.push(document.querySelector('#ovl')?.textContent ?? '');
            await visitor.fill(field('Type build-dev to confirm'), 'build-dev');
            await visitor.click(button('Delete', { exact: true }));
            tell('images.delete', line({ answer: { name: 'build-dev' } }));
            await visitor.see(content('Deleted build-dev'));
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
        expect(engine.of('images.delete')).toHaveLength(1);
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
            await visitor.click(button('Update', { exact: true }));
        });

        // Then - the image is updated, by its own name
        expect(offered).not.toContain('Delete…');
        expect(engine.of('images.update')[0]).toMatchObject({ input: { image: 'macos' } });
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

    test('the guest an interrupted build left is said as that, never as an image on this device', () => {
        // Given - a leftover as the engine lists it
        const left: Image = {
            name: 'build-dev',
            size: UNSERVED,
            state: 'interrupted',
            system: '',
            usedBy: UNSERVED,
        };

        // Then - its own words
        expect(stateOf(left)).toStrictEqual(['warn', 'Interrupted']);
    });
});
