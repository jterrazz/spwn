import { button, content } from '@jterrazz/test';
import { afterEach, describe, expect, test } from 'vitest';

import { mac } from '../../parts/__tests__/mac.ts';
import { ended, faulty, signedIn, slow } from './accounts.ts';
import { spawn } from './pressed.tsx';
import type { Visitor } from './pressed.tsx';
import { refusing } from './refusing.ts';

const LAB = 'lab-2';

const accounts = (): string => document.querySelector('.signins')?.textContent ?? '';

async function visited(
    { shell }: ReturnType<typeof mac>,
    visit: (visitor: Visitor, looks: () => number) => Promise<void>,
): Promise<void> {
    await spawn(
        'sign-in here',
        async (visitor, { engine }) => {
            await visitor.see(button('Sign in to Claude'));
            await visit(visitor, () => engine.of('checks.run').length);
        },
        1,
        shell,
    );
}

// value: the owner opens the sign-in, then another page of the window.
async function elsewhere(visitor: Visitor): Promise<void> {
    await visitor.click(button('Sign in to Claude'));
    await visitor.see(content('Waiting for you to finish in Terminal.'));
    await visitor.click(button('Library'));
    await visitor.see(content('Build software.'));
}

// value: the ready page alone, without what the window says of its own reads.
const page = (): string => document.querySelector('.setup-overview')?.textContent ?? '';

afterEach(() => {
    ended.length = 0;
    faulty.clear();
    refusing.clear();
    signedIn.clear();
    slow.clear();
});

describe('again', () => {
    test('a page opened again while its sign-in is awaited looks once, and hears each return after', async () => {
        // Given - an owner who reads another page meanwhile, and signs in only after a first way back
        const here = mac();
        const looks: number[] = [];
        let first = '';
        await visited(here, async (visitor, looked) => {
            await elsewhere(visitor);
            looks.push(looked());
            globalThis.history.back();
            await visitor.see(content('Not signed in yet.', { exact: false }));
            first = accounts();
            looks.push(looked());
            signedIn.add(LAB);
            here.back();
            await visitor.see(content('Signed in'));
            looks.push(looked());
        });

        // Then - one look for each return, and none by itself
        const [before = 0, ...after] = looks;
        expect(after).toStrictEqual([before + 1, before + 2]);
        expect(first).toContain('Finish in Terminal, or sign in again.');
        expect(here.heard.size).toBe(0);
    });

    test('a look refused on a page opened again says so, and changes nothing it knew', async () => {
        // Given - an awaited sign-in and another need, on an engine that then refuses to look
        const here = mac();
        let end = '';
        await visited(here, async (visitor) => {
            await visitor.click(button('Sign in to Claude'));
            await visitor.see(content('Waiting for you to finish in Terminal.'));
            faulty.add(LAB);
            here.back();
            await visitor.click(button('See the checks'));
            await visitor.gone(button('See the checks'));
            refusing.add(LAB);
            globalThis.history.back();
            await visitor.see(content('Spwn could not check again.', { exact: false }));
            end = page();
        });

        // Then - of the need and of the account
        expect(end).toContain('Spwn could not check again. disk-used needs a look.');
        expect(end).toContain('Spwn could not read whether you are signed in to Claude.');
        expect(end).toContain('Ready.');
    });

    test('a look still running when its page closes never has the last word over a newer one', async () => {
        // Given - a slow look that began before the owner saw to everything, and a newer one that read it all right
        const here = mac();
        let [newer, end] = ['', ''];
        await visited(here, async (visitor) => {
            await visitor.click(button('Sign in to Claude'));
            await visitor.see(content('Waiting for you to finish in Terminal.'));
            faulty.add(LAB);
            here.back();
            await visitor.see(button('See the checks'));
            slow.add(LAB);
            here.back();
            await visitor.see(content('Checking whether', { exact: false }));
            await visitor.click(button('See the checks'));
            await visitor.gone(button('See the checks'));
            slow.clear();
            faulty.clear();
            signedIn.add(LAB);
            globalThis.history.back();
            await visitor.see(content('Signed in'));
            newer = page();
            ended.shift()?.();
            await visitor.click(content('Programs and details'));
            await visitor.see(button('Open its full page'));
            end = page();
        });

        // Then - the page is as the newer one left it
        expect(newer).not.toContain('needs a look');
        expect(end).toBe(newer);
    });
});
