import { button, component, content, field } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Aimed, Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import { module as devices } from '../../pages/devices/page.tsx';
import { Overlaid } from '../overlaid.tsx';
import { fleetOf, NOW } from './world.ts';

function linking(aimed: Fleet['aimed']): { readonly fleet: Fleet; readonly ran: Call[] } {
    const ran: Call[] = [];
    return {
        fleet: {
            ...fleetOf(),
            aimed,
            run: async (call) => {
                ran.push(call);
                return await Promise.resolve({ kind: 'done', said: 'Linked' });
            },
        },
        ran,
    };
}

function Window({ fleet }: { readonly fleet: Fleet }) {
    globalThis.history.replaceState(null, '', '#/devices');
    return <Overlaid clock={() => NOW} fleet={fleet} pages={[devices]} tabs={[]} />;
}

describe('pairing', () => {
    test('the question names the host the name leads to, and nothing runs before its yes', async () => {
        // Given - an engine that says where lab leads
        const names: string[] = [];
        const { fleet, ran } = linking(async (name) => {
            names.push(name);
            return await Promise.resolve({ host: 'lab.tail.example' });
        });
        const before: number[] = [];
        await component.render(<Window fleet={fleet} />, async (visitor) => {
            await visitor.click(button('Add a device…'));
            await visitor.fill(field('Device name'), ' lab ');
            await visitor.click(button('Continue →'));
            await visitor.see(
                content(
                    'Spwn connects over SSH to lab.tail.example and remembers it here only if it answers. It lets no device into either Mac.',
                ),
            );
            before.push(ran.length);
            await visitor.click(button('Link', { exact: true }));
        });

        // Then - the name was read once, and the act left at the yes
        expect(names).toStrictEqual(['lab']);
        expect(before).toStrictEqual([0]);
        expect(ran.map((call) => [call.name, call.inputs])).toStrictEqual([
            ['devices.link', { name: 'lab' }],
        ]);
    });

    test('a link of the Devices page leaves with the mark of the plan its question showed', async () => {
        // Given - an engine whose name leads elsewhere by the time the question opens
        const { fleet, ran } = linking(
            async () => await Promise.resolve({ host: 'lab.tail.example' }),
        );
        const step = 'Connect to other.tail.example over SSH';
        const planning: Fleet = {
            ...fleet,
            plan: async () =>
                await Promise.resolve({ host: 'other.tail.example', mark: 'a1', steps: [step] }),
        };
        let asked = '';
        await component.render(<Window fleet={planning} />, async (visitor) => {
            await visitor.click(button('Add a device…'));
            await visitor.fill(field('Device name'), 'lab');
            await visitor.click(button('Continue →'));
            await visitor.see(content('Link lab?'));
            asked = document.querySelector('[role=alertdialog]')?.textContent ?? '';
            await visitor.click(button('Link', { exact: true }));
        });

        // Then - the host shown and the mark sent are those of one plan
        expect(asked).toContain('Spwn connects over SSH to other.tail.example');
        expect(asked).toContain(step);
        expect(ran.map((call) => [call.name, call.shown?.mark])).toStrictEqual([
            ['devices.link', 'a1'],
        ]);
    });

    test('a host that was not read is said in the sheet, and no yes is offered', async () => {
        // Given - an engine that knows no host for the first name, and one for the second
        const { fleet, ran } = linking(
            async (name): Promise<Aimed> =>
                await Promise.resolve(
                    name === 'lab' ? { host: 'lab.tail.example' } : { said: 'No host is set.' },
                ),
        );
        const offered: boolean[] = [];
        await component.render(<Window fleet={fleet} />, async (visitor) => {
            await visitor.click(button('Add a device…'));
            await visitor.fill(field('Device name'), 'old');
            await visitor.click(button('Continue →'));
            await visitor.see(content('No host is set.'));
            offered.push(document.body.textContent.includes('Link old?'));
            await visitor.fill(field('Device name'), 'lab');
            await visitor.click(button('Continue →'));
            await visitor.see(content('Link lab?'));
        });

        // Then - the first asked nothing, the second its question, and nothing ran
        expect(offered).toStrictEqual([false]);
        expect(ran).toStrictEqual([]);
    });

    test('a host answered once the sheet was closed asks nothing', async () => {
        // Given - an engine that answers where lab leads only when told to, and knows no host for old
        const answers: ((aimed: Aimed) => void)[] = [];
        const { fleet, ran } = linking(async (name) =>
            name === 'old'
                ? await Promise.resolve({ said: 'No host is set.' })
                : await new Promise<Aimed>((resolve) => {
                      answers.push(resolve);
                  }),
        );
        const result = await component.render(<Window fleet={fleet} />, async (visitor) => {
            await visitor.click(button('Add a device…'));
            await visitor.fill(field('Device name'), 'lab');
            await visitor.click(button('Continue →'));
            await visitor.click(button('Cancel'));
            for (const answer of answers) {
                answer({ host: 'lab.tail.example' });
            }
            await visitor.click(button('Add a device…'));
            await visitor.fill(field('Device name'), 'old');
            await visitor.click(button('Continue →'));
            await visitor.see(content('No host is set.'));
        });

        // Then - it was asked, no question opened, and nothing ran
        expect(answers).toHaveLength(1);
        expect(result.content.text).not.toContain('Link lab?');
        expect(ran).toStrictEqual([]);
    });
});
