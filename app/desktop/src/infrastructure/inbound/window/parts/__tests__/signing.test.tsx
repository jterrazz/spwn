import { button, content } from '@jterrazz/test';
import { afterEach, describe, expect, test } from 'vitest';

import {
    ended,
    faulty,
    signedIn,
    slow,
    unread,
} from '../../overlays/__tests__/accounts.ts';
import { spawn } from '../../overlays/__tests__/pressed.tsx';
import { refusing } from '../../overlays/__tests__/refusing.ts';
import type { Visitor } from '../../overlays/__tests__/pressed.tsx';
import { mac } from './mac.ts';

const LAB = 'lab-2';

const accounts = (): string => document.querySelector('.signins')?.textContent ?? '';

const isHeld = (): boolean | undefined =>
    document.querySelector<HTMLButtonElement>('.signins button')?.disabled;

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

afterEach(() => {
    ended.length = 0;
    faulty.clear();
    refusing.clear();
    signedIn.clear();
    slow.clear();
    unread.clear();
});

// value: the owner opens the sign-in, then another page of the window.
async function elsewhere(visitor: Visitor): Promise<void> {
    await visitor.click(button('Sign in to Claude'));
    await visitor.see(content('Waiting for you to finish in Terminal.'));
    await visitor.click(button('Library'));
    await visitor.see(content('Build software.'));
}

const page = (): string => document.querySelector('main')?.textContent ?? '';

describe('signing', () => {
    test('one button says what will happen, then the page waits for its owner', async () => {
        // Given - an account the engine can open the sign-in of
        const here = mac();
        let [before, after] = ['', ''];
        await visited(here, async (visitor) => {
            before = accounts();
            await visitor.click(button('Sign in to Claude'));
            await visitor.see(content('Waiting for you to finish in Terminal.'));
            after = accounts();
        });

        // Then - two names, no command, and no claim
        expect(before).toContain('Terminal opens with Claude’s own sign-in.');
        expect(before).not.toContain('claude auth login');
        expect(here.calls).toStrictEqual([`claude on ${LAB}`]);
        expect(after).not.toContain('Signed in');
    });

    test('the button is held from the press until Terminal answers', async () => {
        // Given - a Terminal that takes its time
        const here = mac('slow');
        const held: (boolean | undefined)[] = [];
        await visited(here, async (visitor) => {
            await visitor.click(button('Sign in to Claude'));
            await visitor.see(content('Opening Terminal.'));
            held.push(isHeld());
            document.querySelector<HTMLButtonElement>('.signins button')?.click();
            here.answer({ state: 'refused', why: 'Terminal did not open' });
            await visitor.see(content('Terminal did not open. Try again.'));
            held.push(isHeld());
        });

        // Then - a second press asks nothing, and the button is let go with the answer
        expect(here.calls).toHaveLength(1);
        expect(held).toStrictEqual([true, false]);
    });

    test('the window back in front reads the check, and only the check says signed in', async () => {
        // Given - an owner who comes back before the end, then once signed in
        const here = mac();
        let [early, end] = ['', ''];
        await visited(here, async (visitor) => {
            await visitor.click(button('Sign in to Claude'));
            await visitor.see(content('Waiting for you to finish in Terminal.'));
            here.back();
            await visitor.see(content('Not signed in yet.', { exact: false }));
            await visitor.see(button('Sign in to Claude'));
            early = accounts();
            signedIn.add(LAB);
            here.back();
            await visitor.see(content('Signed in'));
            end = document.querySelector('main')?.textContent ?? '';
        });

        // Then - the same button stands until then, and nothing is listened to after
        expect(early).toContain('Finish in Terminal, or sign in again.');
        expect(end).toContain('Ready.');
        expect(end).not.toContain('Waiting for you');
        expect(here.heard.size).toBe(0);
    });

    test('a sign-in that does not open says why and offers the same button', async () => {
        // Given - a door that refuses
        const here = mac({ state: 'refused', why: 'the engine is not there to ask' });
        let said = '';
        await visited(here, async (visitor) => {
            await visitor.click(button('Sign in to Claude'));
            await visitor.see(content('The engine is not there to ask. Try again.'));
            await visitor.see(button('Sign in to Claude'));
            said = accounts();
        });

        // Then - nobody is said to be in Terminal
        expect(said).not.toContain('Waiting for you to finish');
    });

    test('an account nobody could read is never drawn as signed out', async () => {
        // Given - a check that no longer answers when the owner comes back
        const here = mac();
        let said = '';
        await visited(here, async (visitor) => {
            await visitor.click(button('Sign in to Claude'));
            await visitor.see(content('Waiting for you to finish in Terminal.'));
            unread.add(LAB);
            here.back();
            await visitor.see(content('Spwn could not read whether', { exact: false }));
            await visitor.see(button('Check again'));
            said = accounts();
        });

        // Then - the page stays, and says neither
        expect(said).toContain('Spwn could not read whether you are signed in to Claude.');
        expect(said).not.toMatch(/Not signed in|Signed out|Signed in/u);
    });

    test('returns that come while a look runs are answered by one more look after it', async () => {
        // Given - an owner who leaves and comes back three times in a row
        const here = mac();
        const looks: number[] = [];
        await visited(here, async (visitor, looked) => {
            await visitor.click(button('Sign in to Claude'));
            await visitor.see(content('Waiting for you to finish in Terminal.'));
            looks.push(looked());
            here.back();
            here.back();
            here.back();
            await visitor.see(content('Not signed in yet.', { exact: false }));
            looks.push(looked());
        });

        // Then - the look of the first return, then a single one for the others
        const [before = 0, after = 0] = looks;
        expect(after - before).toBe(2);
    });

    test('a look that finds another check wrong keeps the computer ready, and says so beside', async () => {
        // Given - an owner who signed in, on a computer whose disk filled meanwhile
        const here = mac();
        let [end, at] = ['', ''];
        await visited(here, async (visitor) => {
            await visitor.click(button('Sign in to Claude'));
            await visitor.see(content('Waiting for you to finish in Terminal.'));
            signedIn.add(LAB);
            faulty.add(LAB);
            here.back();
            await visitor.see(content('disk-used needs a look.'));
            end = document.querySelector('main')?.textContent ?? '';
            await visitor.click(button('See the checks'));
            await visitor.gone(button('See the checks'));
            at = globalThis.location.hash;
        });

        // Then - the page is the same one, with the account signed in, and its link opens the checks
        expect(at).toBe(`#/machine/${LAB}/machinefile`);
        expect(end).toContain('Ready.');
        expect(end).toContain('Signed in');
        expect(end).not.toContain('Waiting for you');
    });

    test('a look that ends after its owner left the page does not bring it back', async () => {
        // Given - an owner who comes back twice, then opens the full page before the look has its answer
        const here = mac();
        const looks: number[] = [];
        let end = '';
        await visited(here, async (visitor, looked) => {
            await visitor.click(button('Sign in to Claude'));
            await visitor.see(content('Waiting for you to finish in Terminal.'));
            looks.push(looked());
            here.back();
            here.back();
            document.querySelector<HTMLButtonElement>('details.quiet button')?.click();
            await visitor.gone(content('Programs and details'));
            await visitor.click(button('Library'));
            await visitor.see(content('Build software.'));
            globalThis.history.back();
            await visitor.see(button('Open terminal'));
            looks.push(looked());
            end = document.querySelector('main')?.textContent ?? '';
        });

        // Then - the look that ran is the last, and the full page stands
        const [before = 0, after = 0] = looks;
        expect(after - before).toBe(1);
        expect(end).not.toContain('Programs and details');
    });

    test('a page opened again after its checks looks once more, and its line goes once all is in order', async () => {
        // Given - an owner who follows the line to the checks, and sees to what was wrong
        const here = mac();
        let end = '';
        await visited(here, async (visitor) => {
            await visitor.click(button('Sign in to Claude'));
            await visitor.see(content('Waiting for you to finish in Terminal.'));
            faulty.add(LAB);
            here.back();
            await visitor.click(button('See the checks'));
            await visitor.gone(button('See the checks'));
            faulty.delete(LAB);
            globalThis.history.back();
            await visitor.see(content('Programs and details'));
            await visitor.gone(content('disk-used needs a look.'));
            end = document.querySelector('main')?.textContent ?? '';
        });

        // Then - the computer is ready, and nothing else needs its owner
        expect(end).toContain('Ready.');
        expect(end).not.toContain('needs a look');
    });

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
