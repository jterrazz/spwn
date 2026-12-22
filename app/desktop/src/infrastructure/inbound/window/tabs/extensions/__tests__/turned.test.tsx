import { button, component, content, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Standing } from '../../../../../../application/fleet/exposed.ts';
import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Follow } from '../../../../../../application/fleet/read.ts';
import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import { module as accounts } from '../../accounts/tab.tsx';
import { module as automations } from '../../automations/tab.tsx';
import { module as network } from '../../network/tab.tsx';
import { module as storage } from '../../storage/tab.tsx';
import { fixture } from './demo.ts';
import { drawn, heard } from './drawn.tsx';

const PLACE = 'development-linux';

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
        plan: async () => await Promise.resolve(['One step']),
        run: async () => await Promise.resolve({ kind: 'done', said: 'Done' }),
        ...over,
    };
}

const DISK = { free: 50, parts: [], rebuilt: [{ name: 'npm cache', size: 2 }], total: 120 };

async function draw(standing: Standing, press?: string) {
    const got = heard();
    const { Tab } = storage;
    const fleet = fleetOf({
        standing: () => answered(standing),
        storage: () => answered(DISK),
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
                { inputs: { extension: 'storage', on: PLACE }, name: 'extensions.off' },
                `Turn Storage off for ${PLACE}?`,
                ['One step'],
            ],
        ]);
    });

    test('one turned off here says so in place of its tab, with the way back on and the usual choice', async () => {
        // Given - storage turned off for this machine
        const { text } = await draw({ default: 'on', from: 'switch', own: 'off', state: 'off' });

        // Then - nothing of the disk, and both ways
        expect(text).not.toContain('What it can free');
        expect(text).toContain('Turn on…');
        expect(text).toContain('Use the default…');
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
