import {
    button,
    component,
    content,
    dialog,
    disabled,
    enabled,
    field,
    within,
} from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { UNSERVED } from '../../../../../application/fleet/read.ts';
import {
    changed,
    clock,
    heard,
    holding,
    last,
    line,
    valueOf,
} from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { engineFleet } from '../../../../outbound/engine/fleet/fleet.ts';
import { module as libraryPage } from '../../pages/library/page.tsx';
import { module as machinesPage } from '../../pages/machines/page.tsx';
import { foundIn } from '../found.ts';
import { spawnOf } from '../held.ts';
import { Overlaid } from '../overlaid.tsx';
import { SpawnSheet } from '../spawn.tsx';
import { spawnable, spawnCall } from '../spawning.ts';
import { libraryEngine } from './creating.ts';

function alone() {
    const engine = holding();
    const fleet = engineFleet({ timer: clock(), transport: engine.transport });
    const devices = heard(fleet.devices);
    const library = heard(fleet.library);
    const mac = {
        id: 'This Mac',
        kind: 'this-mac',
        name: 'This Mac',
        state: 'running',
        title: 'Mac mini',
    };
    engine.of('machines.list')[0]?.tell(line({ answer: { machines: [mac] } }));
    engine.of('devices.list')[0]?.tell(line({ answer: { devices: [] } }));
    const kinds = [
        { files: [{ name: '@spwn/ubuntu-24.04', summary: 'Ubuntu' }], kind: 'image' },
        { files: [{ name: '@spwn/web', summary: 'Web' }], kind: 'machinefile' },
        { files: [{ name: '@spwn/git', summary: 'Git' }], kind: 'plugin' },
    ];
    engine.of('library.list')[0]?.tell(line({ answer: { sources: [{ kinds, source: 'spwn' }] } }));
    const view = {
        devices: valueOf(last(devices)),
        library: valueOf(last(library)),
        now: 0,
        operations: [],
    };
    return { engine, fleet, view };
}

const idle = (): void => undefined;

async function submit(id: string, input: Readonly<Record<string, string>>): Promise<void> {
    const { engine, fleet, view } = alone();
    const spawn = spawnOf({ view }, { machinefile: id });
    expect(spawn.device).toBe('This Mac');
    const entry = spawnable(view).find((one) => one.id === id);
    if (!entry) {
        throw new Error(id);
    }
    const call = spawnCall(view, entry, spawn, fleet.source);
    const remote = { ...call, inputs: { ...call.inputs, on: 'other-mac' } };
    expect(fleet.built(remote.name, remote)).toBe(false);
    const go = (): void => {
        void fleet.run(call, { kind: 'yes' });
    };
    await component.render(
        <SpawnSheet
            built={fleet.built}
            change={idle}
            close={idle}
            copy={idle}
            go={go}
            source={fleet.source}
            spawn={spawn}
            view={view}
        />,
        async (visitor) => {
            const buttonOf = button('Create only', { exact: false });
            await visitor.see(enabled(buttonOf));
            await visitor.click(buttonOf);
        },
    );

    const create = engine.of('machines.create')[0];
    expect(create?.input).toStrictEqual(input);
    expect(create?.word).toStrictEqual({ confirmed: true });
    create?.tell(line({ answer: {} }));
}

function choices(): void {
    const { view } = alone();
    expect(spawnOf({ view })).toMatchObject({
        device: 'This Mac',
        machinefile: '@spwn/ubuntu-24.04',
    });
    expect(foundIn(view, [], 'spawn').map((one) => one.doing)).toStrictEqual([
        { kind: 'spawn', on: 'This Mac' },
        { kind: 'spawn', machinefile: '@spwn/ubuntu-24.04' },
        { kind: 'spawn', machinefile: '@spwn/web' },
    ]);
}

const IMAGE = { size: UNSERVED, system: 'linux' as const, usedBy: [] };

// value: the sheet with no entry asked, on a library whose first image is not on this Mac and whose second is.
function hereFirst(): void {
    const { view } = alone();
    const library = view.library.flatMap((one) =>
        one.kind === 'image' ? [{ ...one, id: '@spwn/macos', name: 'macos' }, one] : [one],
    );
    const images = [
        { ...IMAGE, name: 'macos', state: 'absent' as const },
        { ...IMAGE, name: 'ubuntu-24.04', state: 'here' as const },
    ];
    expect(spawnOf({ view: { ...view, images, library } }).machinefile).toBe('@spwn/ubuntu-24.04');
    expect(spawnOf({ view: { ...view, library } }).machinefile).toBe('@spwn/macos');
}

async function retrySpawn(): Promise<void> {
    const { engine, fleet } = libraryEngine('webdev');
    let refusedAt = '';
    let duplicate = false;
    const when =
        'the new disk would leave less than 15% free on the host or its capacity is unreadable';
    const told = `T${when.slice(1)}.`;
    const create = () => engine.of('machines.create');
    globalThis.history.replaceState(null, '', '#/library/gallery');
    const result = await component.render(
        <Overlaid clock={() => 0} fleet={fleet} pages={[libraryPage, machinesPage]} tabs={[]} />,
        async (visitor) => {
            const spawnButton = button('Create only', { exact: false });
            const sheet = dialog('Webdev');
            await visitor.hover(content('Webdev', { exact: true }));
            await visitor.click(button('Spawn'));
            await visitor.fill(field('Name', { exact: false }), 'first');
            await visitor.click(spawnButton);
            await visitor.press('Meta>}k{/Meta');
            await visitor.gone(dialog('Find or do'));
            await visitor.press('Escape');
            await visitor.see(disabled(button('Spawning…', { exact: false })));
            create()[0]?.tell(line({ failure: { code: 'machine.low-space', when } }));
            await visitor.see(within(sheet, content(told)));
            refusedAt = globalThis.location.hash;
            duplicate = document.querySelector('.act-result') !== null;
            await visitor.see(enabled(spawnButton));
            await visitor.fill(field('Name', { exact: false }), 'retry');
            await visitor.click(spawnButton);
            create()[1]?.tell(line({ answer: {} }));
            await visitor.gone(sheet);
        },
    );
    expect([refusedAt, duplicate]).toStrictEqual(['#/library/gallery', false]);
    expect(create().map((one) => one.input)).toStrictEqual([
        { from: 'webdev', name: 'first' },
        { from: 'webdev', name: 'retry' },
    ]);
    expect(result.html.text).toContain(`id="live" role="status">${told}`);
    expect(globalThis.location.hash).toBe('#/machines');
}

async function retryBatch(): Promise<void> {
    const { engine, fleet, second } = libraryEngine('web');
    const create = () => engine.of('machines.create');
    const when =
        'the new disk would leave less than 15% free on the host or its capacity is unreadable';
    const told = `T${when.slice(1)}.`;
    globalThis.history.replaceState(null, '', '#/library/gallery');
    await component.render(
        <Overlaid clock={() => 0} fleet={fleet} pages={[libraryPage, machinesPage]} tabs={[]} />,
        async (visitor) => {
            const sheet = dialog('Web');
            await visitor.hover(content('Web', { exact: true }));
            await visitor.click(button('Spawn'));
            await visitor.click(button('2'));
            await visitor.see(content('Creates web-1, web-2'));
            await visitor.click(button('Spawn 2 machines', { exact: false }));
            const made = { id: 'web-1', name: 'web-1', state: 'stopped' };
            create()[0]?.tell(line({ answer: made }));
            await changed(engine, 'machines.list', { answer: { machines: [made] } });
            await visitor.see(disabled(button('Spawning…', { exact: false })));
            await second;
            create()[1]?.tell(line({ failure: { code: 'machine.low-space', when } }));
            await visitor.see(within(sheet, content(`Created web-1. ${told}`)));
            await visitor.click(content('Details'));
            await visitor.see(content('spwn-next machines create web-2 --from web'));
            await visitor.click(button('Retry web-2', { exact: false }));
            create()[2]?.tell(line({ answer: {} }));
            await visitor.gone(sheet);
        },
    );
    expect(create().map((one) => one.input)).toStrictEqual([
        { from: 'web', name: 'web-1' },
        { from: 'web', name: 'web-2' },
        { from: 'web', name: 'web-2' },
    ]);
    expect(globalThis.location.hash).toBe('#/machines');
}

const unfollowed = {
    code: 'machine.unfollowed',
    subject: 'the disk of this device is full',
    when: 'the machine was made from a Machinefile, then could not follow it, so it follows none',
};
// value: what the window says of it, with its reason.
const UNFOLLOWED = `${unfollowed.when}: ${unfollowed.subject}`;

async function continueBatch(): Promise<void> {
    const { engine, fleet, second } = libraryEngine('web');
    const create = () => engine.of('machines.create');
    globalThis.history.replaceState(null, '', '#/library/gallery');
    await component.render(
        <Overlaid clock={() => 0} fleet={fleet} pages={[libraryPage, machinesPage]} tabs={[]} />,
        async (visitor) => {
            await visitor.hover(content('Web', { exact: true }));
            await visitor.click(button('Spawn'));
            await visitor.click(button('3'));
            await visitor.click(button('Spawn 3 machines', { exact: false }));
            const machines = ['web-1', 'web-2'].map((name) => ({
                id: name,
                name,
                state: 'stopped',
            }));
            create()[0]?.tell(line({ answer: machines[0] }));
            await visitor.see(disabled(button('Spawning…', { exact: false })));
            await second;
            create()[1]?.tell(line({ failure: unfollowed }));
            await changed(engine, 'machines.list', { answer: { machines } });
            const words = `Created web-1, web-2. ${UNFOLLOWED}. To make web-2 follow its Machinefile, run spwn-next machinefile follow web --on web-2`;
            await visitor.see(within(dialog('Web'), content(words)));
            await visitor.click(content('Details'));
            await visitor.see(content('spwn-next machines create web-3 --from web'));
            await visitor.click(button('Retry web-3', { exact: false }));
            create()[2]?.tell(line({ answer: {} }));
            await visitor.gone(dialog('Web'));
        },
    );
    expect(create().map((one) => one.input)).toStrictEqual([
        { from: 'web', name: 'web-1' },
        { from: 'web', name: 'web-2' },
        { from: 'web', name: 'web-3' },
    ]);
}

async function keptMachine(): Promise<void> {
    const { engine, fleet } = libraryEngine('web');
    globalThis.history.replaceState(null, '', '#/library/gallery');
    const words = `Created web-1. ${UNFOLLOWED}. To make web-1 follow its Machinefile, run spwn-next machinefile follow web --on web-1`;
    const result = await component.render(
        <Overlaid clock={() => 0} fleet={fleet} pages={[libraryPage, machinesPage]} tabs={[]} />,
        async (visitor) => {
            await visitor.hover(content('Web', { exact: true }));
            await visitor.click(button('Spawn'));
            await visitor.click(button('Create only', { exact: false }));
            engine.of('machines.create')[0]?.tell(line({ failure: unfollowed }));
            await visitor.see(within(dialog('Spawn a computer'), content(words)));
            await visitor.gone(button('Retry', { exact: false }));
            await visitor.gone(button('Create only', { exact: false }));
            await visitor.click(button('Close'));
            await visitor.gone(dialog('Spawn a computer'));
        },
    );
    expect(result.html.text).toContain(`id="live" role="status">${words}`);
    expect(engine.of('machines.create')).toHaveLength(1);
}

describe('spawn', () => {
    test('a machine made without its follow leaves only the unattempted suffix', continueBatch);

    test('a single machine made without its follow offers recovery and no create', keptMachine);

    test(
        'a partial batch retries only the second machine after the watch reports the first',
        retryBatch,
    );

    test(
        'a low-space refusal stays visible in the sheet until an edited retry succeeds',
        retrySpawn,
    );

    test.each([
        ['@spwn/ubuntu-24.04', { image: 'ubuntu-24.04', name: 'ubuntu-24-04-1' }],
        ['@spwn/web', { from: '@spwn/web', name: 'web-1' }],
    ] as const)('the Create only button carries %s with no paired devices', submit);

    test('the empty-state default and palette offer only creation sources', choices);

    test('the sheet opens on an image of this Mac when there is one', hereFirst);

    test('a name and the reviewed overrides go unchanged to the engine', async () => {
        // Given - an image override for a followed file
        const { engine, fleet, view } = alone();
        const entry = view.library[1];
        if (!entry) {
            throw new Error('Missing fixture');
        }
        const spawn = {
            ...spawnOf({ view }, { machinefile: entry.id }),
            name: 'Équipe Test',
            options: { image: 'debian', cpus: '3', memory: '6G', disk: '90G' },
        };
        const ran = fleet.run(spawnCall(view, entry, spawn, 'engine'), { kind: 'yes' });
        const create = engine.of('machines.create')[0];
        create?.tell(line({ answer: {} }));
        await ran;

        // Then - only the engine assigns an id
        expect(create?.input).toStrictEqual({
            from: '@spwn/web',
            name: 'Équipe Test',
            image: 'debian',
            cpus: '3',
            memory: '6G',
            disk: '90G',
        });
    });

    test('a failed download explains its deepest cause and repair', async () => {
        // Given - the failure chain carried by the engine
        const { engine, fleet, view } = alone();
        const entry = view.library[0];
        if (!entry) {
            throw new Error('Missing fixture');
        }
        const ran = fleet.run(spawnCall(view, entry, spawnOf({ view }), 'engine'), {
            kind: 'yes',
        });
        const holds = {
            code: 'hypervisor.unbooted',
            when: 'the guest did not boot',
            subject: 'Virtualization is not available on this hardware',
            repair: 'Choose a Mac with virtualization support.',
        };
        engine.of('machines.create')[0]?.tell(
            line({
                failure: {
                    code: 'machine.no-image',
                    when: 'no image',
                    holds: { code: 'image.build-failed', when: 'build failed', holds },
                },
            }),
        );

        // Then - selecting the same image again is not the proposed repair
        await expect(ran).resolves.toStrictEqual({
            kind: 'refused',
            said: 'Virtualization is not available on this hardware. Choose a Mac with virtualization support.',
        });
    });
});
