import { button, component, content, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type {
    Storage as Disk,
    Rebuildable,
    Standing,
} from '../../../../../../application/fleet/exposed.ts';
import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Follow } from '../../../../../../application/fleet/read.ts';
import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import { module as accounts } from '../../accounts/tab.tsx';
import { module as automations } from '../../automations/tab.tsx';
import { module as network } from '../../network/tab.tsx';
import { module as servers } from '../../servers/tab.tsx';
import { module as storage } from '../../storage/tab.tsx';
import { fixture } from './demo.ts';
import { drawn, heard } from './drawn.tsx';

const PLACE = 'domekitchen-linux';

function answered<T>(value: T): Follow<T> {
    return (told) => {
        told({ at: 0, kept: false, kind: 'read', value });
        return () => undefined;
    };
}

function fleetOf(over: Partial<Fleet>): Fleet {
    return {
        ...fixture('unserved'),
        built: () => true,
        plan: async () => await Promise.resolve({ mark: '0123456789abcdef', steps: ['One step'] }),
        run: async () => await Promise.resolve({ kind: 'done', said: 'Done' }),
        ...over,
    };
}

const DISK = {
    free: 50,
    parts: [],
    rebuilt: [{ name: 'npm cache', size: 2 }],
    total: 120,
} satisfies Disk;

// value: a disk that still holds an image Spwn fetched, and one it did not.
const LEFT: Disk = {
    ...DISK,
    fetches: { frees: 5, size: 61 },
    fetched: [
        { name: 'ghcr.io/x/ubuntu', size: 5 },
        { kept: 'delete the folder ~/kept', name: 'ghcr.io/x/macos', size: 24 },
        { kept: 'dev may share its disk', name: 'ghcr.io/x/debian' },
    ],
};

async function draw(standing: Standing, press?: string, disk: Disk = DISK) {
    const got = heard();
    const { Tab } = storage;
    const fleet = fleetOf({
        standing: () => answered(standing),
        storage: () => answered(disk),
    });
    const result = await component.render(
        drawn(<Tab machine={PLACE} />, fleet, got),
        async (visitor) => {
            await visitor.see(heading(`Storage on ${PLACE}`));
            if (press !== undefined) {
                await visitor.click(button(press));
            }
        },
    );
    return { asked: got.asked, text: result.content.text };
}

// value: a server kept running by a yes, on by its Machinefile or by the switch of its machine.
const marked = (from: 'file' | 'switch') =>
    fleetOf({
        servers: () =>
            answered({
                checked: 0,
                health: 'no check is set',
                keeps: {
                    given: true,
                    says: 'Spwn starts it again when it stops by itself.',
                    tone: 'ok',
                },
                server: true,
                tone: 'off',
            }),
        standing: () => answered({ file: 'webdev', from, state: 'on' }),
    });

describe('turned', () => {
    test('an extension that is on is turned off for this machine alone', async () => {
        // Given - storage on by default
        const { asked, text } = await draw(
            { default: 'on', from: 'default', state: 'on' },
            'Turn off…',
        );

        // Then - the tab still draws, and the question names the machine and folds the plan
        expect(text).toContain('What it can free');
        expect(asked.map((act) => [act.call, act.title, act.exact])).toStrictEqual([
            [
                {
                    inputs: { extension: 'storage', on: PLACE },
                    name: 'extensions.off',
                    shown: { mark: '0123456789abcdef', name: '' },
                },
                `Turn Storage off for ${PLACE}?`,
                ['One step'],
            ],
        ]);
    });

    test('the fetched images nothing uses are drawn, and freeing them asks for them alone', async () => {
        // Given - one Spwn fetched, one it did not, and one a machine may share
        const on = { default: 'on', from: 'default', state: 'on' } as const;
        const { asked, text } = await draw(on, 'Free images…', LEFT);

        // Then - each is named, the last two are said kept, and the question is of the images
        expect(text).toMatch(
            /Fetched images[\s\S]*On this disk\s*5\sGB can be freed now\.\s*61\sGB/u,
        );
        expect(text).toMatch(/Kept: delete the folder ~\/kept.*Kept: dev may share its disk/su);
        expect(asked.map(({ call }) => [call.name, call.inputs])).toStrictEqual([
            ['storage.free', { device: PLACE, folder: 'images' }],
        ]);

        // Then - with none that may go, no act is offered
        const kept = await draw(on, undefined, { ...LEFT, fetched: LEFT.fetched?.slice(1) ?? [] });
        expect(kept.text).toContain('ghcr.io/x/macos');
        expect(kept.text).not.toContain('Free images…');
    });

    test('one turned off here says so in place of its tab, with the way back on and the usual choice', async () => {
        // Given - storage turned off for this machine
        const { text } = await draw({ default: 'on', from: 'switch', own: 'off', state: 'off' });

        // Then - nothing of the disk, and both ways
        expect(text).not.toContain('What it can free');
        expect(text).toContain('Turn on…');
        expect(text).toContain('Use the default…');
    });

    test('a machine that is no server is made one by the question of servers, with its plan and its name typed, never by a bare switch', async () => {
        // Given - servers off by default, as it is on every machine
        const got = heard();
        const { Tab } = servers;
        const fleet = fleetOf({
            servers: () =>
                answered({
                    checked: 0,
                    health: 'no check is set',
                    keeps: UNSERVED,
                    server: false,
                    tone: 'off',
                }),
            standing: () => answered({ default: 'off', from: 'default', state: 'off' }),
        });

        // When - it is made a server
        const result = await component.render(
            drawn(<Tab machine={PLACE} />, fleet, got),
            async (visitor) => {
                await visitor.click(button('Make it a server…'));
            },
        );

        // Then - one question, that carries the mark of the plan it shows
        expect(result.content.text).not.toContain('Turn on…');
        expect(got.asked.map((act) => [act.call, act.typed, act.consequences])).toStrictEqual([
            [
                {
                    inputs: { machine: PLACE },
                    name: 'servers.enable',
                    shown: { mark: '0123456789abcdef', name: PLACE },
                },
                PLACE,
                [{ text: 'One step' }],
            ],
        ]);
    });

    test('a server its Machinefile marks has its yes taken back in the window, and one with a switch has the switch alone', async () => {
        // Given - a server kept running by a yes, marked by its file, then by the switch of this machine
        const { Tab } = servers;
        const got = heard();

        // When - the yes of the first is taken back
        const result = await component.render(
            drawn(<Tab machine={PLACE} />, marked('file'), got),
            async (visitor) => {
                await visitor.see(content('Its Machinefile makes it a server.', { exact: false }));
                await visitor.click(button('Stop keeping it running…'));
            },
        );
        const switched = await component.render(
            drawn(<Tab machine={PLACE} />, marked('switch'), heard()),
            async (visitor) => {
                await visitor.see(button('Turn off…'));
            },
        );

        // Then - a plain question for this machine alone, that says what stays, and its line
        const line = 'servers disable --on domekitchen-linux --by-file --yes';
        expect(got.asked.map((act) => [act.call, act.title, act.typed])).toStrictEqual([
            [
                { inputs: { machine: PLACE }, name: 'servers.disable' },
                `Stop keeping ${PLACE} running?`,
                undefined,
            ],
        ]);
        expect(got.asked[0]?.body).toContain('Its Machinefile still makes it a server');
        expect(got.asked[0]?.command).toStrictEqual({ line: `spwn-next ${line}` });
        expect(result.html.text).toContain(line);
        expect(switched.content.text).not.toContain('Stop keeping it running…');
    });

    test('on this Mac the act stands on the row of .cache alone, and nothing is offered without that row', async () => {
        // Given - this Mac, with .cache sized, then with no row for it
        const { Tab } = storage;
        const cache = { name: 'the whole .cache', shared: true, size: 2.2 } as const;
        const got = heard();
        const mac = (rebuilt: readonly Rebuildable[]) =>
            fleetOf({
                devices: fixture('real').devices,
                extensions: fixture('real').extensions,
                storage: () => answered({ ...DISK, rebuilt }),
            });
        let row = '';

        // When - each is drawn, and the act of the first pressed
        const sized = await component.render(
            drawn(<Tab machine="This Mac" />, mac([...DISK.rebuilt, cache]), got),
            async (visitor) => {
                await visitor.see(button('Empty…'));
                row =
                    [...document.querySelectorAll('.xtab button')]
                        .find((one) => one.textContent === 'Empty…')
                        ?.closest('.row')?.textContent ?? '';
                await visitor.click(button('Empty…'));
            },
        );
        const unsized = await component.render(
            drawn(<Tab machine="This Mac" />, mac(DISK.rebuilt), heard()),
            async (visitor) => {
                await visitor.see(content('Npm cache'));
            },
        );

        // Then - one act, on its own row, that asks the name and says what may not come back
        expect(row).toContain('.cache');
        expect(row).not.toContain('Npm cache');
        expect(sized.content.text).not.toContain('Free space…');
        expect(got.asked.map((act) => [act.call.inputs, act.typed, act.body])).toStrictEqual([
            [
                { device: 'This Mac', folder: '.cache' },
                '.cache',
                'Everything in .cache is deleted. Some programs keep data in .cache that they cannot fetch again. Close what uses it first.',
            ],
        ]);
        expect(unsized.content.text).not.toMatch(/Empty…|Free space…/u);
    });

    test('a signed-in account and a signed-out one are laid out the same on a narrow window', async () => {
        // Given - one of each
        const { Tab } = accounts;
        const fleet = fleetOf({
            accounts: () =>
                answered([
                    { id: 'gh', name: 'GitHub', said: 'Signed in as alex', signedIn: true },
                    { id: 'npm', name: 'npm', said: 'Signed out', signedIn: false },
                ]),
        });
        let lefts: number[][] = [];

        // When - they are drawn 358 px wide
        await component.render(
            <div style={{ width: 358 }}>{drawn(<Tab machine={PLACE} />, fleet, heard())}</div>,
            async (visitor) => {
                await visitor.see(content('Signed in as alex'));
                lefts = [...document.querySelectorAll('.sign-state')].map((one) =>
                    [...one.querySelectorAll('.tx > *')].map((part) =>
                        Math.round(part.getBoundingClientRect().left),
                    ),
                );
            },
        );

        // Then - the name over what it says, at the same place in both rows
        expect(lefts).toHaveLength(2);
        expect(new Set(lefts.flat()).size).toBe(1);
    });

    test('one its Machinefile decides has no button', async () => {
        // Given - a file that turns storage on
        const { text } = await draw({ file: 'webdev', from: 'file', state: 'on' });

        // Then - its state and nothing to press
        expect(text).toContain('On');
        expect(text).not.toContain('Turn off…');
    });

    test('a plan refused says why in the page, and asks nothing', async () => {
        // Given - an engine that refuses to say the plan
        const got = heard();
        const { Tab } = storage;
        const fleet = fleetOf({
            plan: async () => {
                await Promise.resolve();
                throw new Error('The machine is stopped.');
            },
            storage: () => answered(DISK),
        });

        // When - space is freed
        const result = await component.render(
            drawn(<Tab machine={PLACE} />, fleet, got),
            async (visitor) => {
                await visitor.click(button('Free space…'));
                await visitor.see(content('The machine is stopped.'));
            },
        );

        // Then - the reason, in place
        expect(got.asked).toStrictEqual([]);
        expect(result.html.text).toContain('role="alert"');
    });

    test('what a tool left is moved, a share is stopped, a job removed, an account signed out', async () => {
        // Given - one of each on the machine
        const got = heard();
        const fleet = fleetOf({
            accounts: () => answered([{ id: 'gh', name: 'GitHub', said: 'alex', signedIn: true }]),
            automations: () =>
                answered([
                    { broken: true, name: 'com.example.sync', state: 'Last run failed' },
                    { broken: true, name: 'spwn.watch', own: true, state: 'Last run failed' },
                ]),
            extensions: fixture('real').extensions,
            left: () => answered({ from: '.npm', plugin: 'npm', size: '1.2 GB' }),
            network: () =>
                answered({
                    ports: [],
                    shares: [{ link: 'https://dev.example', port: 3000, reach: 'your devices' }],
                    signIn: UNSERVED,
                }),
            storage: () => answered(DISK),
        });
        const pages = [
            [storage, 'Move it…'],
            [network, 'Stop sharing…'],
            [automations, 'Remove…'],
            [accounts, 'Sign out…'],
        ] as const;

        // When - each is pressed
        for (const [{ Tab }, verb] of pages) {
            await component.render(drawn(<Tab machine={PLACE} />, fleet, got), async (visitor) => {
                await visitor.click(button(verb));
            });
        }

        // Then - each question, with the name to type for what moves or is destroyed
        expect(got.asked.map((act) => [act.call.name, act.typed, act.danger])).toStrictEqual([
            ['storage.move', 'npm', false],
            ['ports.unshare', undefined, false],
            ['automations.remove', 'com.example.sync', true],
            ['accounts.sign-out', undefined, false],
        ]);
    });
});
