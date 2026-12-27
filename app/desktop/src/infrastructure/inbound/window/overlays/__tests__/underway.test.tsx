import { button, component, content, dialog, field, heading } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import {
    changed,
    clock,
    holding,
    line,
    lined,
} from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { engineFleet } from '../../../../outbound/engine/fleet/fleet.ts';
import { actsOf } from '../../../../outbound/engine/watched.ts';
import { module as machinePage } from '../../pages/machine/page.tsx';
import { module as machinesPage } from '../../pages/machines/page.tsx';
import { Overlaid, useOverlays } from '../overlaid.tsx';
import { later } from './later.ts';

const making = {
    call: 'machines.create',
    cancellable: true,
    id: 'made-by-command',
    label: 'Creating Lab',
    started: 1,
    state: 'running',
    steps: [{ name: 'Boot', state: 'running' }],
    target: { kind: 'machine', name: 'lab' },
};
const made = { ...making, ended: 2, state: 'done', steps: [] };
const signing = {
    call: 'accounts.sign-in',
    cancellable: true,
    id: 'sign-in-lab',
    label: 'Signing in to GitHub on Lab',
    started: 3,
    state: 'running',
    steps: [
        {
            name: 'wait',
            shown: { address: 'https://github.com/login/device', code: 'WDJB-MJHT' },
            state: 'running',
        },
    ],
    target: { kind: 'machine', name: 'lab' },
};

const computer = { id: 'this-mac', kind: 'this-mac', name: 'this-mac', state: 'running' };
const guest = (state: string) => ({ id: 'lab', name: 'Lab', state, system: 'linux' });

const kinds = [{ files: [{ name: '@spwn/ubuntu-24.04', summary: 'Ubuntu' }], kind: 'image' }];

// value: a window that asked for nothing, on an engine that made Lab for the command.
function commanded(
    machines: readonly object[],
    operations: readonly object[],
    lines: 'unread' | readonly object[] = [],
) {
    const engine = holding();
    const answers: Readonly<Record<string, unknown>> = {
        'devices.list': { devices: [] },
        'journal.show': { lines },
        'library.list': { sources: [{ kinds, source: 'spwn' }] },
        'machinefile.list': { files: [], machine: 'lab' },
        'machines.list': { machines },
        'operations.list': { operations },
    };
    const { promise: read, resolve } = Promise.withResolvers<undefined>();
    const transport = later((call, input, tell, word) => {
        const answer = answers[call];
        if (call === 'journal.show' && lines === 'unread') {
            tell(line({ failure: { code: 'journal.failed', when: 'the journal is locked' } }));
        } else if (answer !== undefined) {
            tell(line({ answer }));
        }
        return engine.transport(call, input, tell, word);
    });
    const fleet = engineFleet({
        acts: actsOf(),
        timer: clock(),
        transport: lined((call, input, tell, word) =>
            transport(
                call,
                input,
                (heard) => {
                    tell(heard);
                    if (call === 'machinefile.list') {
                        resolve(undefined);
                    }
                },
                word,
            ),
        ),
    });
    return { engine, fleet, read };
}

const drawn = (fleet: Parameters<typeof Overlaid>[0]['fleet'], address: string) => {
    globalThis.history.replaceState(null, '', address);
    return <Overlaid clock={() => 0} fleet={fleet} pages={[machinesPage, machinePage]} tabs={[]} />;
};

function Opener(): ReactElement {
    const { pair } = useOverlays();
    return (
        <button onClick={pair} type="button">
            Open the sheet
        </button>
    );
}

const told = (call: string, at: number) => ({
    at: new Date(at).toISOString(),
    call,
    outcome: 'done',
    target: 'lab',
});

const main = () => document.querySelector('main')?.textContent ?? '';

describe('underway', () => {
    test('a guest the command made has its usual page, with the sign-in that waits', async () => {
        // Given - a guest that follows no Machinefile, and a sign-in under way on it
        const { fleet } = commanded([computer, guest('running')], [made, signing]);
        let says = '';
        await component.render(drawn(fleet, '#/machine/lab/overview'), async (visitor) => {
            await visitor.see(content('Waiting for you at github.com'));
            await visitor.see(button('Cancel…'));
            await visitor.see(heading('Lab'));
            says = main();
        });

        // Then - nothing of a setup nobody began here
        expect(document.querySelector('.setup-overview')).toBeNull();
        expect(says).not.toMatch(/Review the|Continue|setup|Choose a Machinefile/u);
    });

    test('a guest that follows no Machinefile offers no setup to continue', async () => {
        // Given - the guest of the command, its Machinefile read, its creation forgotten
        const { engine, fleet, read } = commanded([computer, guest('running')], []);
        let says = '';
        await component.render(drawn(fleet, '#/machine/lab/overview'), async (visitor) => {
            await visitor.see(heading('Lab'));
            await read;

            // When - it stops
            await changed(engine, 'machines.list', {
                answer: { machines: [computer, guest('stopped')] },
            });
            await visitor.see(button('Start'));
            says = main();
        });

        // Then - its own words
        expect(says).not.toMatch(/Continue|Review the/u);
    });

    test('deleted while its page is open, it is said gone', async () => {
        // Given - the page of the guest
        const { engine, fleet } = commanded([computer, guest('running')], [made]);
        const result = await component.render(
            drawn(fleet, '#/machine/lab/overview'),
            async (visitor) => {
                await visitor.see(heading('Lab'));

                // When - the command deletes it
                await changed(engine, 'machines.list', { answer: { machines: [computer] } });
                await visitor.see(heading('This machine is gone'));
            },
        );

        // Then - nothing sends its owner to another page
        expect(result.content.text).not.toContain('Creation finished');
    });

    test('while the command makes it, its page says so and Machines lists no computer of this window', async () => {
        // Given - a creation under way
        const { fleet } = commanded([computer], [making]);
        await component.render(drawn(fleet, '#/machine/lab/overview'), async (visitor) => {
            await visitor.see(button('Cancel creation'));
            await visitor.gone(heading('This machine is gone'));
        });
        const list = await component.render(drawn(fleet, '#/machines'), async (visitor) => {
            await visitor.see(heading('Machines'));
        });

        // Then - only a computer asked for here is new here
        expect(list.content.text).not.toContain('New computers');
    });

    test.each([
        {
            how: 'whose failure the engine keeps',
            lines: [],
            operations: [{ ...made, said: 'The disk is full.', state: 'failed' }],
            says: 'Its creation failed. The disk is full.',
        },
        {
            how: 'the engine did not outlive',
            lines: [],
            operations: [{ ...made, state: 'interrupted' }],
            says: 'Its creation was interrupted and never finished.',
        },
        {
            how: 'that only the journal remembers',
            lines: [{ ...told('machines.create', 1), failure: 'no-room', outcome: 'failed' }],
            operations: [],
            says: 'Its creation did not finish. Its journal lines stay.',
        },
    ])(
        'after a reload, a creation $how is said not made, and is asked again by its name',
        async ({ lines, operations, says }) => {
            // Given - a window that asked for nothing, on an engine where Lab was never made
            const { fleet } = commanded([computer], operations, lines);
            let [said, typed] = ['', ['']];
            await component.render(drawn(fleet, '#/machine/lab/overview'), async (visitor) => {
                await visitor.see(heading('lab was not made'));
                said = main();

                // When - its owner tries again
                await visitor.click(button('Try again'));
                await visitor.see(heading('Spawn a computer'));
                await visitor.see(field('Name', { exact: false }));
                typed = [...document.querySelectorAll('input')].map((one) => one.value);
            });

            // Then - why, never that it was deleted, and its name is already typed
            expect(said).toContain(says);
            expect(said).not.toContain('deleted');
            expect(typed).toContain('lab');
        },
    );

    test('a machine made again after a failure, then deleted, is said deleted', async () => {
        // Given - the failure the engine keeps, and a deletion after it
        const { fleet } = commanded(
            [computer],
            [{ ...made, state: 'failed' }],
            [told('machines.delete', 5)],
        );
        const result = await component.render(
            drawn(fleet, '#/machine/lab/overview'),
            // When - its page opens
            async (visitor) => {
                await visitor.see(heading('This machine is gone'));
            },
        );

        // Then - its own words
        expect(result.content.text).toContain('It was deleted.');
    });

    test('a machine that is not there is never said deleted when the journal cannot be read', async () => {
        // Given - no machine, no operation of it, and a journal that fails to open
        const { fleet } = commanded([computer], [], 'unread');
        const result = await component.render(
            drawn(fleet, '#/machine/lab/overview'),
            // When - its page opens
            async (visitor) => {
                await visitor.see(heading('lab is not here'));
            },
        );

        // Then - the page says what it could not read
        expect(result.content.text).toContain('The Journal could not be read');
        expect(result.content.text).not.toContain('It was deleted');
    });

    test('under an open sheet, its page follows a machine stopped, renamed, then deleted', async () => {
        // Given - the page of a running guest, and a sheet over it
        const { engine, fleet } = commanded([computer, guest('running')], []);
        const listed = async (...machines: readonly object[]) => {
            await changed(engine, 'machines.list', {
                answer: { machines: [computer, ...machines] },
            });
        };
        globalThis.history.replaceState(null, '', '#/machine/lab/overview');
        const result = await component.render(
            <Overlaid clock={() => 0} fleet={fleet} pages={[machinesPage, machinePage]} tabs={[]}>
                <Opener />
            </Overlaid>,
            async (visitor) => {
                await visitor.see(heading('Lab'));
                await visitor.click(button('Open the sheet'));
                await visitor.see(dialog('Add a device'));

                // When - the command stops it, renames it, then deletes it
                await listed(guest('stopped'));
                await visitor.see(button('Start'));
                await listed({ ...guest('stopped'), name: 'Atelier' });
                await visitor.see(heading('Atelier'));
                await listed();
                await visitor.see(heading('This machine is gone'));
            },
        );

        // Then - each was drawn while the sheet stayed open
        expect(result.html.text).toContain('aria-modal');
    });
});
