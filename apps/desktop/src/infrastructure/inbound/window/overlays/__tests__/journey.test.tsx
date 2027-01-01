import { button, component, content, dialog, field } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { line } from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { module as libraryPage } from '../../pages/library/page.tsx';
import { module as machinePage } from '../../pages/machine/page.tsx';
import { module as machinesPage } from '../../pages/machines/page.tsx';
import { libraryEngine } from './creating.ts';
import { WithEditor } from './given.tsx';
import { stood } from './world.ts';

const claim = {
    id: 'creating',
    call: 'machines.create',
    target: { kind: 'machine', name: 'lab-2' },
    started: 1,
    cancellable: true,
    steps: [],
    state: 'running',
    label: 'Creating Lab',
};

describe('journey', () => {
    test('the engine sheet explains a blocked name and omits the unsent owner', async () => {
        // Given - a sheet on this device
        let described: null | string | undefined;
        let early: number | undefined;
        const { engine, fleet } = libraryEngine('web');
        globalThis.history.replaceState(null, '', '#/build');
        await component.render(
            <WithEditor clock={() => 0} fleet={fleet} pages={[libraryPage]} tabs={[]} />,
            async (visitor) => {
                await visitor.hover(content('Web', { exact: true }));
                await visitor.click(button('Spawn'));
                await visitor.fill(field('Name', { exact: false }), 'Étude-');

                // Then - a visible description explains how to continue
                described = document
                    .querySelector('[data-spawn]')
                    ?.getAttribute('aria-describedby');
                await visitor.see(content('Remove the dash at the end of the name.'));
                await visitor.gone(field('For whom'));
                await visitor.click(content('Details'));
                await visitor.see(field('Source'));
                engine
                    .of('devices.show')
                    .at(-1)
                    ?.tell(
                        line({
                            answer: {
                                this: true,
                                fingerprint: 'local',
                                channels: [],
                                cores: 8,
                                memoryBytes: 16 * 1024 ** 3,
                            },
                        }),
                    );
                await visitor.see(content('8 cores · 16 GiB total memory'));
                await visitor.fill(field('Name', { exact: false }), 'Étude');
                await stood();
                await visitor.press('Enter');

                // Then - its image may be a download: Return goes to the button, which starts it
                early = engine.of('machines.create').length;
                await visitor.press('Enter');
                await visitor.see(content('Waiting for the engine to accept this request.'));
            },
        );
        expect(early).toBe(0);
        expect(described).toBe('spawn-reason');
    });

    test('a refused attempt leaves no success toast above the retry controls', async () => {
        // Given - an accepted request whose engine then refuses it
        const { engine, fleet } = libraryEngine('web');
        let toast = '';
        globalThis.history.replaceState(null, '', '#/build');
        await component.render(
            <WithEditor
                clock={() => 0}
                fleet={fleet}
                pages={[libraryPage, machinePage]}
                tabs={[]}
            />,
            async (visitor) => {
                await visitor.hover(content('Web', { exact: true }));
                await visitor.click(button('Spawn'));
                await visitor.click(button('Create only', { exact: false }));
                const create = engine.of('machines.create')[0];
                create?.tell(line({ operation: claim }));
                await visitor.see(button('Cancel creation'));
                create?.tell(
                    line({ failure: { code: 'machine.no-image', when: 'Image unavailable' } }),
                );
                await visitor.click(button('Review retry'));
                await visitor.see(dialog('New machine'));
                toast = document.querySelector('#toasts')?.textContent ?? '';
            },
        );

        // Then - the sheet itself carries the problem
        expect(toast).toBe('');
    });

    test('the first claim releases the window before a final answer', async () => {
        // Given - the engine accepts Lab under its own id
        let hash = '';
        let hung: boolean | undefined;
        const { engine, fleet } = libraryEngine('web');
        globalThis.history.replaceState(null, '', '#/build');
        await component.render(
            <WithEditor
                clock={() => 0}
                fleet={fleet}
                pages={[libraryPage, machinesPage, machinePage]}
                tabs={[]}
            />,
            async (visitor) => {
                await visitor.hover(content('Web', { exact: true }));
                await visitor.click(button('Spawn'));
                await visitor.fill(field('Name', { exact: false }), 'Lab');
                await visitor.click(button('Create only', { exact: false }));
                const create = engine.of('machines.create')[0];
                create?.tell(line({ operation: claim }));

                // Then - the response is still open while navigation works
                await visitor.gone(dialog('New machine'));
                await visitor.see(button('Cancel creation'));
                ({ hash } = globalThis.location);
                hung = create?.hung();

                create?.tell(line({ answer: { id: 'lab-2', name: 'Lab', state: 'stopped' } }));
            },
        );
        expect([hash, hung, engine.of('machines.create')[0]?.input]).toStrictEqual([
            '#/machine/lab-2/overview',
            false,
            { from: 'web', name: 'Lab' },
        ]);
    });
});
