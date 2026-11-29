import {
    button,
    component,
    content,
    dialog,
    field,
    focused,
    waitUntil,
    within,
} from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { composeReplay } from '../../../composition/compose';
import { recordingsOf } from '../../../infrastructure/outbound/engine-replay/recordings';
import { recordingOf } from '../../../infrastructure/outbound/engine-replay/replay';
import { EngineProvider } from '../../dependencies/dependencies';
import { PAGES } from '../../screens/registry';
import { Window } from '../window';

const recordingFor = await recordingsOf('two-macs');

// hazard: press wraps a key longer than one letter in braces, so a chord is user-event's hold and release
// hazard: with its outer braces left to press, and a bracket is doubled to be read as itself.
const COMMAND_K = 'Control>}k{/Control';
const COMMAND_BACK = 'Control>}[[{/Control';

const find = dialog('Find');
const query = within(find, field('Find'));

function windowOnHome() {
    const dependencies = composeReplay({ recording: recordingFor('two-macs') });
    return (
        <EngineProvider dependencies={dependencies}>
            <Window initial={{ page: 'home' }} pages={PAGES} />
        </EngineProvider>
    );
}

const LONGEST = [
    ['development-linux', 'jterrazz-mac-mini-new'],
    ['development-macos', 'jterrazz-mac-mini-new'],
    ['studio-infrastructure', 'jterrazz-mac-mini'],
] as const;

// value: two-macs with its other Mac and that Mac's server under other names, in every request and answer.
function windowNaming(vm: string, mac: string) {
    const said = JSON.stringify(recordingFor('two-macs'))
        .replaceAll('"infra"', JSON.stringify(vm))
        .replaceAll('mac-mini', mac);
    const dependencies = composeReplay({ recording: recordingOf(JSON.parse(said)) });
    return (
        <EngineProvider dependencies={dependencies}>
            <Window initial={{ page: 'home' }} pages={PAGES} />
        </EngineProvider>
    );
}

function textOf(row: HTMLElement): string {
    return row.textContent ?? '';
}

function tabRows(address: string): HTMLElement[] {
    const labels = [...document.querySelectorAll<HTMLElement>('[role="option"] span')];
    return labels.filter((label) => textOf(label).startsWith(`${address} › `));
}

function pathNames(): HTMLElement[] {
    return [...document.querySelectorAll<HTMLElement>('nav[aria-label="Path"] [data-fits]')];
}

function cut(drawn: HTMLElement[]): string[] {
    return drawn.filter((one) => one.scrollWidth > one.clientWidth).map(textOf);
}

describe('Find', () => {
    test('the choice starts on the first row as drawn, the machine before its tabs', async () => {
        // Given - the window on Home over two-macs
        const result = await component.render(windowOnHome(), async (visitor) => {
            await visitor.see(content('2 things need you.'));

            // When - Find is opened, linux typed and Enter pressed at once
            await visitor.press(COMMAND_K);
            await visitor.fill(query, 'linux');
            await visitor.press('Enter');
            await visitor.gone(find);
        });

        // Then - linux-1 itself opened, on its Overview, and none of its tabs
        expect(result.html.text).toMatch(/aria-label="Overview"[^>]*role="tabpanel"/u);
    });

    test('the arrows move the choice and wrap at both ends', async () => {
        // Given - the palette holding linux-1's Activity, Packages and Accounts, in the tab bar's order
        const result = await component.render(windowOnHome(), async (visitor) => {
            await visitor.click(button('Find'));
            await visitor.fill(query, 'linux-1 › ac');

            // When - down three times, wrapping to Activity, then up twice, wrapping back through Accounts
            await visitor.press('ArrowDown');
            await visitor.press('ArrowDown');
            await visitor.press('ArrowDown');
            await visitor.press('ArrowUp');
            await visitor.press('ArrowUp');
            await visitor.press('Enter');
            await visitor.gone(find);
        });

        // Then - the choice was Packages, the tab now open
        expect(result.html.text).toMatch(/aria-label="Packages"[^>]*role="tabpanel"/u);
    });

    test('escape closes it and gives the keyboard back to its opener', async () => {
        // Given - the palette opened from the bar's Find
        const result = await component.render(windowOnHome(), async (visitor) => {
            const opener = button('Find');
            await visitor.click(opener);
            await visitor.see(focused(query));

            // When - Escape is pressed
            await visitor.press('Escape');

            // Then - the palette is gone and the keyboard is back on Find
            await visitor.gone(find);
            await visitor.see(focused(opener));
        });
        expect(result.errors.text).toBe('');
    });

    test('the Add a Mac action opens its dialog in place of the palette', async () => {
        // Given - the window on Home over two-macs
        const result = await component.render(windowOnHome(), async (visitor) => {
            await visitor.press(COMMAND_K);

            // When - add is typed and Enter pressed
            await visitor.fill(query, 'add a mac');
            await visitor.press('Enter');

            // Then - the palette gave way to the Add a Mac dialog
            await visitor.gone(find);
            await visitor.see(within(dialog('Add a Mac'), field('Its Tailscale name')));
        });
        expect(result.errors.text).toBe('');
    });

    test('while a dialog is open, ⌘K and ⌘[ do nothing, so the draft stays', async () => {
        // Given - New machine opened from Home, a name typed in it
        const result = await component.render(windowOnHome(), async (visitor) => {
            await visitor.click(button('New machine'));
            const sheet = dialog('New machine on mac-mini');
            await visitor.see(sheet);
            await visitor.fill(within(sheet, field('Name')), 'gate5');

            // When - ⌘K and ⌘[ are pressed inside it
            await visitor.press(COMMAND_K);
            await visitor.press(COMMAND_BACK);

            // Then - no palette, and the sheet still holds its draft
            await visitor.gone(find);
            await visitor.see(within(sheet, field('Name')));
        });
        expect(result.html.text).toContain('value="gate5"');
    });

    test("another Mac's machine is listed by its address, and the longest real addresses are drawn whole", async () => {
        // Given - two-macs, its other Mac and that Mac's server named as the three longest of the owner's machines
        const clipped: string[] = [];
        const drawn: string[] = [];

        // When - Find lists each one's tabs
        for (const [vm, mac] of LONGEST) {
            const address = `${vm}.${mac}`;
            await component.render(windowNaming(vm, mac), async (visitor) => {
                await visitor.see(content('2 things need you.'));
                await visitor.click(button('Find'));
                await visitor.fill(query, `${address} ›`);
                await waitUntil(() => tabRows(address).length > 0, { why: `${address} listed` });
                clipped.push(...cut(tabRows(address)));

                // When - the machine itself is picked, and the title bar names it
                await visitor.fill(query, address);
                await visitor.press('Enter');
                await visitor.gone(find);
                await waitUntil(() => pathNames().some((one) => textOf(one) === vm), {
                    why: `${vm} in the title bar`,
                });
                drawn.push(pathNames().map(textOf).join(' / '));
                clipped.push(...cut(pathNames()));
            });
        }

        // Then - each was listed with its tabs and titled by its Mac then its name, and nothing drawn is cut
        expect(drawn).toStrictEqual(LONGEST.map(([vm, mac]) => `Fleet / ${mac} / ${vm}`));
        expect(clipped).toStrictEqual([]);
    });
});
