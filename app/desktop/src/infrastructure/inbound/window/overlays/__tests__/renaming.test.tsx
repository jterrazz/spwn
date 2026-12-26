import { button, component, content, field } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet, Ran } from '../../../../../application/fleet/gateway.ts';
import type { Call, Device } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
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

const renameTo = (name: string): Call => ({
    inputs: { machine: ID, name },
    name: 'machines.edit',
});

// value: the devices of a fleet, whose machine is deleted when told.
function leaving(fleet: Fleet) {
    let isLeft = false;
    const told = new Set<() => void>();
    const devices: Fleet['devices'] = (hear) => {
        let last: Parameters<typeof hear>[0] = { kind: 'waiting' };
        const tell = (): void => {
            hear(isLeft && last.kind === 'read' ? { ...last, value: without(last.value) } : last);
        };
        told.add(tell);
        const stop = fleet.devices((read) => {
            last = read;
            tell();
        });
        return () => {
            told.delete(tell);
            stop();
        };
    };
    const leave = (): void => {
        isLeft = true;
        for (const tell of told) {
            tell();
        }
    };
    return { devices, leave };
}

const without = (devices: readonly Device[]): readonly Device[] =>
    devices.map((device) => {
        const machines = servedOf(device.machines)?.filter((one) => one.id !== ID);
        return machines === undefined ? device : { ...device, machines };
    });

function Window({ fleet }: { readonly fleet: Fleet }) {
    globalThis.history.replaceState(null, '', `#/machine/${ID}/overview`);
    return <Overlaid clock={() => NOW} fleet={fleet} pages={[machine]} tabs={[]} />;
}

const verb = (): HTMLButtonElement | null => document.querySelector('#ovl .ft .btn.pri');

const asked = () => [
    document.querySelector<HTMLInputElement>('#ovl input')?.value,
    verb()?.disabled,
];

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
            for (const name of ['This Mac', 'this-mac', 'ThisMac']) {
                await visitor.fill(field('Name'), 'Lab');
                await visitor.fill(field('Name'), name);
                await visitor.see(content('This Mac has that name. Choose a different name.'));
                closed.push(verb()?.disabled);
            }
            await visitor.fill(field('Name'), 'Domekitchen-Linux');
            closed.push(verb()?.disabled);
        });

        // Then - nothing was asked, and its own name in another case can be
        expect(closed).toStrictEqual([true, true, true, true, true, false]);
        expect(ran).toStrictEqual([]);
    });

    test('a refusal of the engine stays in the sheet with the name typed', async () => {
        // Given - an engine that refuses the name
        const { fleet } = answering(
            async () => await Promise.resolve({ kind: 'refused', said: 'Its disk is full.' }),
        );
        let kept: string | undefined;
        await component.render(<Window fleet={fleet} />, async (visitor) => {
            await visitor.click(MORE);
            await visitor.click(content('Rename…'));
            await visitor.fill(field('Name'), 'Lab');
            await stood();
            await visitor.press('Enter');
            await visitor.see(content('Its disk is full.'));
            kept = document.querySelector<HTMLInputElement>('#ovl input')?.value;
        });

        // Then - the name typed can be corrected
        expect(kept).toBe('Lab');
    });

    test('a name given elsewhere is followed until its person types, and never given back', async () => {
        // Given - the sheet of a machine, not typed in yet
        const { fleet, ran } = answering();
        const seen: unknown[] = [];
        await component.render(<Window fleet={fleet} />, async (visitor) => {
            await visitor.click(MORE);
            await visitor.click(content('Rename…'));
            await fleet.run(renameTo('Lab'), { kind: 'yes' });
            await visitor.see(content('Rename Lab', { exact: true }));
            seen.push(asked());
            await visitor.fill(field('Name'), 'Attic');
            await fleet.run(renameTo('Cellar'), { kind: 'yes' });
            await visitor.see(content('Rename Cellar', { exact: true }));
            seen.push(asked());
        });

        // Then - the field took the new name with nothing to ask, then kept the word typed
        expect(seen).toStrictEqual([
            ['Lab', true],
            ['Attic', false],
        ]);
        expect(ran).toHaveLength(2);
    });

    test('a machine deleted under the sheet is said gone there, with no command to run', async () => {
        // Given - the sheet of a machine, and a name typed
        const { fleet } = answering();
        const { devices, leave } = leaving(fleet);
        let after: unknown[] = [];
        await component.render(<Window fleet={{ ...fleet, devices }} />, async (visitor) => {
            await visitor.click(MORE);
            await visitor.click(content('Rename…'));
            await visitor.fill(field('Name'), 'Lab');
            leave();
            await visitor.see(content('This machine is gone.'));
            after = [verb()?.disabled, document.querySelector('#ovl .cmdline')];
        });

        // Then - nothing can be asked of it
        expect(after).toStrictEqual([true, null]);
    });

    test('the longest name with no space is said whole on the narrowest page', async () => {
        // Given - a name of 64 letters
        const { fleet } = answering();
        const name = 'W'.repeat(64);
        let edges: unknown[] = [];
        await component.render(<Window fleet={fleet} />, async (visitor) => {
            await visitor.click(MORE);
            await visitor.click(content('Rename…'));
            await visitor.fill(field('Name'), name);
            await visitor.click(button('Rename', { exact: true }));
            await visitor.see(content(`Renamed to ${name}`));
            const toast = document.querySelector('#toasts .toast');
            const { left = -1, right = -1 } = toast?.getBoundingClientRect() ?? {};
            edges = [left >= 0, right <= innerWidth, toast?.scrollWidth === toast?.clientWidth];
        });

        // Then - no end of it is off the page
        expect(edges).toStrictEqual([true, true, true]);
    });
});
