import { button, component, content, field } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet, Ran } from '../../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import { module as machine } from '../../pages/machine/page.tsx';
import { Overlaid } from '../overlaid.tsx';
import { fleetOf, NOW, stood } from './world.ts';

const ID = 'domekitchen-linux';
const MORE = button(`More actions for ${ID}`);

function answering(answer?: (call: Call) => Promise<Ran>) {
    const fleet = fleetOf();
    const ran: Call[] = [];
    const wired: Fleet = {
        ...fleet,
        run: async (call, given) => {
            ran.push(call);
            return await (answer?.(call) ?? fleet.run(call, given));
        },
    };
    return { fleet: wired, ran };
}

function Window({ fleet }: { readonly fleet: Fleet }) {
    globalThis.history.replaceState(null, '', `#/machine/${ID}/overview`);
    return <Overlaid clock={() => NOW} fleet={fleet} pages={[machine]} tabs={[]} />;
}

const verb = (): HTMLButtonElement | null => document.querySelector('#ovl .ft .btn.pri');

describe('renaming', () => {
    test('a machine takes its new name in place, and its page and the focus stay', async () => {
        // Given - the menu of a machine that runs
        const { fleet, ran } = answering();
        let opened: unknown[] = [];
        let after: unknown[] = [];
        await component.render(<Window fleet={fleet} />, async (visitor) => {
            await visitor.click(MORE);
            await visitor.click(content('Rename…'));
            const input = document.querySelector<HTMLInputElement>('#ovl input');
            opened = [
                input?.value,
                input?.selectionEnd === ID.length && input.selectionStart === 0,
                verb()?.disabled,
            ];
            await visitor.fill(field('Name'), ' Kitchen  bench ');
            await visitor.see(
                content(`machines edit ${ID} --name "Kitchen bench"`, { exact: false }),
            );
            await visitor.click(button('Rename', { exact: true }));
            await visitor.see(button('More actions for Kitchen bench'));
            after = [
                globalThis.location.hash,
                document.querySelector('h1')?.textContent,
                document.activeElement?.getAttribute('aria-label'),
                document.querySelectorAll('#toasts .dot').length,
            ];
        });

        // Then - one act on the id, the name selected at first, the page followed, and one dot by the end
        expect(opened).toStrictEqual([ID, true, true]);
        expect(ran.map((call) => [call.name, call.inputs])).toStrictEqual([
            ['machines.edit', { machine: ID, name: 'Kitchen bench' }],
        ]);
        expect(after).toStrictEqual([
            `#/machine/${ID}/overview`,
            expect.stringContaining('Kitchen bench'),
            'More actions for Kitchen bench',
            1,
        ]);
    });

    test('a name another machine holds, or none can have, is said before the press', async () => {
        // Given - the sheet of a machine
        const { fleet, ran } = answering();
        const closed: (boolean | undefined)[] = [];
        await component.render(<Window fleet={fleet} />, async (visitor) => {
            await visitor.click(MORE);
            await visitor.click(content('Rename…'));
            await visitor.fill(field('Name'), 'TMP-Bench9');
            await visitor.see(content('TMP-Bench9 is taken. Choose a different name.'));
            closed.push(verb()?.disabled);
            await visitor.fill(field('Name'), 'a'.repeat(65));
            await visitor.see(content('Use 1 to 64 visible characters.'));
            closed.push(verb()?.disabled);
            await visitor.fill(field('Name'), 'Domekitchen-Linux');
            closed.push(verb()?.disabled);
        });

        // Then - nothing was asked, and its own name in another case can be
        expect(closed).toStrictEqual([true, true, false]);
        expect(ran).toStrictEqual([]);
    });

    test('a refusal of the engine stays in the sheet with the name typed', async () => {
        // Given - an engine that refuses the name
        const { fleet } = answering(
            async () => await Promise.resolve({ kind: 'refused', said: 'This Mac has that name.' }),
        );
        let kept: string | undefined;
        await component.render(<Window fleet={fleet} />, async (visitor) => {
            await visitor.click(MORE);
            await visitor.click(content('Rename…'));
            await visitor.fill(field('Name'), 'this-mac');
            await stood();
            await visitor.press('Enter');
            await visitor.see(content('This Mac has that name.'));
            kept = document.querySelector<HTMLInputElement>('#ovl input')?.value;
        });

        // Then - the name typed can be corrected
        expect(kept).toBe('this-mac');
    });
});
