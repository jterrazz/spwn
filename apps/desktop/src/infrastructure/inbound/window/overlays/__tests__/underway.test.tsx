import { button, component, content, dialog, field, heading, option } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import {
    changed,
    clock,
    holding,
    line,
    lined,
    tellChange,
} from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { engineFleet } from '../../../../outbound/engine/fleet/fleet.ts';
import { actsOf } from '../../../../outbound/engine/watched.ts';
import { module as machinePage } from '../../pages/machine/page.tsx';
import { module as machinesPage } from '../../pages/machines/page.tsx';
import { Overlaid, useOverlays } from '../overlaid.tsx';
import { later } from './later.ts';
import { CANCEL_HELD } from './world.ts';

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

const SEEN = '0123456789abcdef';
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
    const answers: Record<string, unknown> = {
        'devices.list': { devices: [] },
        'journal.show': { lines },
        'library.list': { sources: [{ kinds, source: 'spwn' }] },
        'machinefile.list': { files: [], machine: 'lab' },
        'machines.list': { machines },
        'operations.list': { operations },
    };
    const { promise: read, resolve } = Promise.withResolvers<undefined>();
    let listRevision = 0;
    const transport = later((call, input, tell, word) => {
        const answer = answers[call];
        // invariant: as the overview asks for more facts, its new watch catches up on the latest list.
        if (call === 'facts.watch' && listRevision > 0) {
            const current = { answer: answers['machines.list'] };
            tellChange({ input, tell }, 'machines.list', current, { rev: listRevision });
        } else if (call === 'journal.show' && lines === 'unread') {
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
    // value: the machines there are from now on, told as they change and at each read.
    const lists = async (...guests: readonly object[]) => {
        const answer = { machines: [computer, ...guests] };
        answers['machines.list'] = answer;
        listRevision += 1;
        await changed(engine, 'machines.list', { answer }, { rev: listRevision });
    };
    return { engine, fleet, lists, read };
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

function Spawner(): ReactElement {
    const { spawn } = useOverlays();
    return (
        <button
            onClick={(event) => {
                spawn({}, event.currentTarget);
            }}
            type="button"
        >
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
        const { fleet, lists, read } = commanded([computer, guest('running')], []);
        let says = '';
        await component.render(drawn(fleet, '#/machine/lab/overview'), async (visitor) => {
            await visitor.see(heading('Lab'));
            await read;

            // When - it stops
            await lists(guest('stopped'));
            await visitor.see(button('Start'));
            says = main();
        });

        // Then - its own words
        expect(says).not.toMatch(/Continue|Review the/u);
    });

    test('deleted while its page is open, it is said gone', async () => {
        // Given - the page of the guest
        const { fleet, lists } = commanded([computer, guest('running')], [made]);
        const result = await component.render(
            drawn(fleet, '#/machine/lab/overview'),
            async (visitor) => {
                await visitor.see(heading('Lab'));

                // When - the command deletes it
                await lists();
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
            lines: [{ ...told('machines.create', 1), outcome: 'failed', sentence: 'no room' }],
            operations: [],
            says: 'Its creation did not finish. No room. Its journal lines stay.',
        },
    ])(
        'after a reload, a creation $how is said not made, and is asked again by its name',
        async ({ lines, operations, says }) => {
            // Given - a window that asked for nothing, on an engine where Lab was never made
            const { engine, fleet } = commanded([computer], operations, lines);
            const asked: unknown[] = [];
            let said = '';
            await component.render(drawn(fleet, '#/machine/lab/overview'), async (visitor) => {
                await visitor.see(heading('lab was not made'));
                said = main();

                // When - its owner tries again
                await visitor.click(button('Try again'));
                await visitor.see(heading('New machine'));
                asked.push(
                    document.activeElement?.getAttribute('role'),
                    document.querySelector('[role=option][aria-selected=true]'),
                );

                // When - its owner chooses the image, then creates it
                await visitor.click(option('Ubuntu 24.04', { exact: false }));
                await visitor.see(field('Name', { exact: false }));
                asked.push(engine.of('machines.create').length);
                await visitor.click(button('Create only', { exact: false }));
            });

            // Then - why, never that it was deleted; no image is proposed, and its name counts as typed
            expect(said).toContain(says);
            expect(said).not.toContain('deleted');
            expect(asked).toStrictEqual(['option', null, 0]);
            expect(engine.of('machines.create')[0]?.input).toMatchObject({ name: 'lab' });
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

    test.each(['Delete', 'Start'])(
        'deleted under the question « %s », a machine is said gone there',
        async (verb) => {
            // Given - the question of a stopped machine
            const { engine, fleet, lists } = commanded([computer, guest('stopped')], []);
            const left: unknown[] = [];
            await component.render(drawn(fleet, '#/machine/lab/overview'), async (visitor) => {
                if (verb === 'Delete') {
                    await visitor.click(button('More actions for Lab'));
                    await visitor.click(content('Delete…'));
                } else {
                    await visitor.click(button('Start'));
                }
                await visitor.see(content(`${verb} Lab?`));
                engine
                    .of('machines.show')
                    .at(-1)
                    ?.tell(line({ answer: { ...guest('stopped'), seen: SEEN } }));

                // When - the command deletes it
                await lists();
                await visitor.see(content('This machine is gone.'));
                await visitor.see(CANCEL_HELD);
                left.push(
                    document.querySelector<HTMLButtonElement>('#ovl .ft .btn:last-child')?.disabled,
                    document.activeElement?.textContent,
                );
            });

            // Then - only Cancel is left
            expect(left).toStrictEqual([true, 'escCancel']);
        },
    );

    test('made here from an image, a machine has its usual page, and is said gone once deleted', async () => {
        // Given - a machine this window makes from an image, which sets nothing up
        const { engine, fleet, lists } = commanded([computer], []);
        globalThis.history.replaceState(null, '', '#/machines');
        let says = '';
        const result = await component.render(
            <Overlaid clock={() => 0} fleet={fleet} pages={[machinesPage, machinePage]} tabs={[]}>
                <Spawner />
            </Overlaid>,
            async (visitor) => {
                await visitor.click(button('Open the sheet'));
                await visitor.click(button('Create only', { exact: false }));
                const create = engine.of('machines.create')[0];
                create?.tell(line({ operation: making }));
                await visitor.see(button('Cancel creation'));

                // When - it is made and left stopped, then deleted by the command
                create?.tell(line({ answer: guest('stopped') }));
                await lists(guest('stopped'));
                await visitor.see(button('Start'));
                await visitor.gone(content('Stopped · Start to continue setup'));
                says = main();
                await lists();
                await visitor.see(heading('This machine is gone'));
            },
        );

        // Then - no setup is offered, and nothing sends its owner to another page
        expect(says).not.toMatch(/Continue|setup/u);
        expect(result.content.text).not.toContain('Creation finished');
    });

    test('under an open sheet, its page follows a machine stopped, renamed, then deleted', async () => {
        // Given - the page of a running guest, and a sheet over it
        const { fleet, lists } = commanded([computer, guest('running')], []);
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
                await lists(guest('stopped'));
                await visitor.see(button('Start'));
                await lists({ ...guest('stopped'), name: 'Atelier' });
                await visitor.see(heading('Atelier'));
                await lists();
                await visitor.see(heading('This machine is gone'));
            },
        );

        // Then - each was drawn while the sheet stayed open
        expect(result.html.text).toContain('aria-modal');
    });
});
