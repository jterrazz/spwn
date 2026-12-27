import { button, clock, component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { focusHeading, returned } from '../../shell/holding.ts';

// value: what holds the focus once an overlay opened from a button has closed, on a page whose title held it or not.
async function heldAfter(titled: boolean): Promise<string> {
    let held = '';
    const page = (
        <div className="in">
            <h1 tabIndex={-1}>Machines</h1>
            <button type="button">Find</button>
        </div>
    );
    await component.render(page, async (visitor) => {
        await visitor.see(heading('Machines'));
        await visitor.see(button('Find'));
        if (titled) {
            document.querySelector('h1')?.focus();
        }
        using scheduler = clock.run('2026-12-06T10:00:00Z');
        returned(document.querySelector('button'));
        await clock.advance(0);
        held = document.activeElement?.tagName ?? '';
    });
    return held;
}

// value: a press anywhere, which ends what one page owes before the next is drawn.
function pressedElsewhere(): void {
    document.dispatchEvent(new PointerEvent('pointerdown'));
}

// value: what holds the focus once a page opened from a button drew its title late, a key pressed meanwhile or not.
async function heldLate(pressed: boolean): Promise<string> {
    let held = '';
    const page = (
        <div className="in">
            <button type="button">Find</button>
        </div>
    );
    await component.render(page, async (visitor) => {
        await visitor.see(button('Find'));
        document.querySelector('button')?.focus();
        focusHeading();
        if (pressed) {
            document.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Shift' }));
        }
        const title = document.createElement('h1');
        title.textContent = 'Machines';
        document.querySelector('.in')?.append(title);
        await visitor.see(heading('Machines'));
        held = document.activeElement?.tagName ?? '';
        title.remove();
        pressedElsewhere();
    });
    return held;
}

// value: the row whose button has the focus once a sheet closed and the row that opened it is gone.
async function heldBeside(names: readonly string[]): Promise<string> {
    let held = '';
    const page = (
        <div className="in">
            <h1>Accounts</h1>
            <div id="rows" />
        </div>
    );
    await component.render(page, async (visitor) => {
        await visitor.see(heading('Accounts'));
        const rows = document.querySelector('#rows');
        const drawn = (all: readonly string[]): void => {
            rows?.replaceChildren(
                ...all.map((name) => {
                    const row = document.createElement('div');
                    row.innerHTML = `<b>${name}</b><button type="button">Sign in…</button>`;
                    return row;
                }),
            );
        };
        drawn(['GitHub']);
        const opener = document.querySelector<HTMLElement>('#rows button');
        drawn(names);
        returned(opener);
        const active = document.activeElement;
        const beside = active?.closest('#rows > div')?.querySelector('b')?.textContent;
        held = beside ?? active?.tagName ?? '';
        drawn([]);
        pressedElsewhere();
    });
    return held;
}

describe('focus', () => {
    test('a closed overlay gives the focus back to its opener, but never takes it from the title of a page it opened', async () => {
        // Given - an overlay closed over the page it was opened on, then one that opened a page
        const over = await heldAfter(false);
        const opened = await heldAfter(true);

        // Then - the button, then the title
        expect([over, opened]).toStrictEqual(['BUTTON', 'H1']);
    });

    test('a title drawn late takes the focus from what opened its page, but never once a key was pressed', async () => {
        // Given - a page opened from a button, then one where a key that moves nothing is pressed before the title
        const waited = await heldLate(false);
        const pressed = await heldLate(true);

        // Then - the title, then the button
        expect([waited, pressed]).toStrictEqual(['H1', 'BUTTON']);
    });

    test('a row drawn new has the focus back, the same button of another row never', async () => {
        // Given - the row that opened a sheet drawn new, then gone while another stays
        const again = await heldBeside(['GitHub']);
        const other = await heldBeside(['Claude']);

        // Then - the row, then the title
        expect([again, other]).toStrictEqual(['GitHub', 'H1']);
    });
});
