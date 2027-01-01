import { button, content, field } from '@jterrazz/test';
import { afterEach, describe, expect, test } from 'vitest';

import { changed } from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { mac } from '../../parts/__tests__/mac.ts';
import { ended, faulty, signedIn, slow } from './accounts.ts';
import { spawn } from './pressed.tsx';
import type { Simulated, Visitor } from './pressed.tsx';
import { refusing } from './refusing.ts';

const LAB = 'lab-2';

const accounts = (): string => document.querySelector('.signins')?.textContent ?? '';

async function visited(
    { shell }: ReturnType<typeof mac>,
    visit: (visitor: Visitor, looks: () => number, engine: Simulated['engine']) => Promise<void>,
): Promise<void> {
    await spawn(
        'sign-in here',
        async (visitor, { engine }) => {
            await visitor.see(button('Sign in to Claude'));
            await visit(visitor, () => engine.of('checks.run').length, engine);
        },
        1,
        shell,
    );
}

// value: the owner opens the sign-in, then another page of the window.
async function elsewhere(visitor: Visitor): Promise<void> {
    await visitor.click(button('Sign in to Claude'));
    await visitor.see(content('Waiting for you to finish in Terminal.'));
    await visitor.click(button('Machinefiles'));
    await visitor.click(button('Browse templates', { exact: false }));
    await visitor.see(content('Build software.'));
}

// value: the same name spawned again, once the computer that had it is gone.
async function remade(visitor: Visitor, engine: Simulated['engine']): Promise<void> {
    await changed(engine, 'machines.list', { answer: { machines: [] } });
    await visitor.hover(content('Build software.'));
    await visitor.click(button('Spawn'));
    await visitor.fill(field('Name', { exact: false }), 'Lab');
    await visitor.click(button('Spawn it', { exact: false }));
    await visitor.see(button('Sign in to Claude'));
}

// value: the page has heard all it was told once it answers a press.
async function settled(visitor: Visitor): Promise<void> {
    await visitor.click(content('Programs and details'));
    await visitor.see(button('Open its full page'));
}

// value: the ready page alone, without what the window says of its own reads.
const page = (): string => document.querySelector('.setup-overview')?.textContent ?? '';

// invariant: what its file says comes after the rest, in its own time: a page is kept whole only once that is read.
async function whole(visitor: Visitor): Promise<string> {
    await visitor.see(content('Fixes a small program.', { exact: false }));
    return page();
}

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
            globalThis.history.go(-2);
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
            await visitor.see(content('Spwn could not read whether', { exact: false }));
            end = await whole(visitor);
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
            newer = await whole(visitor);
            ended.shift()?.();
            await settled(visitor);
            end = await whole(visitor);
        });

        // Then - the page is as the newer one left it
        expect(newer).not.toContain('needs a look');
        expect(end).toBe(newer);
    });

    test('a page opened again with nothing awaited does not look', async () => {
        // Given - a ready computer whose owner opened no sign-in, and has seen another page
        const here = mac();
        const looks: number[] = [];
        await visited(here, async (visitor, looked) => {
            looks.push(looked());
            await visitor.click(button('Machinefiles'));
            await visitor.click(button('Browse templates', { exact: false }));
            await visitor.see(content('Build software.'));
            globalThis.history.go(-2);
            await visitor.see(button('Sign in to Claude'));
            await settled(visitor);
            looks.push(looked());
        });

        // Then - it neither asks nor listens
        expect(looks[1]).toBe(looks[0]);
        expect(here.heard.size).toBe(0);
    });

    test('a page left while Terminal opens does not look when the opening is refused', async () => {
        // Given - an owner on another page when Terminal answers that it did not open
        const here = mac('slow');
        const looks: number[] = [];
        let end = '';
        await visited(here, async (visitor, looked) => {
            await visitor.click(button('Sign in to Claude'));
            await visitor.see(content('Opening Terminal.'));
            looks.push(looked());
            await visitor.click(button('Machinefiles'));
            await visitor.click(button('Browse templates', { exact: false }));
            await visitor.see(content('Build software.'));
            here.answer({ state: 'refused', why: 'Terminal did not open' });
            await visitor.see(content('Build software.'));
            globalThis.history.go(-2);
            await visitor.see(button('Sign in to Claude'));
            await settled(visitor);
            looks.push(looked());
            end = accounts();
        });

        // Then - no look, then or on the way back, for no sign-in is open
        expect(looks[1]).toBe(looks[0]);
        expect(end).toContain('Spwn never sees your password.');
        expect(here.heard.size).toBe(0);
    });

    test('a computer made again under the same name inherits no open sign-in', async () => {
        // Given - a sign-in awaited and a look still running on a computer that is then deleted and made again
        const here = mac();
        let [fresh, end, heard] = ['', '', -1];
        await visited(here, async (visitor, _, engine) => {
            await visitor.click(button('Sign in to Claude'));
            await visitor.see(content('Waiting for you to finish in Terminal.'));
            slow.add(LAB);
            here.back();
            await visitor.see(content('Checking whether', { exact: false }));
            slow.clear();
            await visitor.click(button('Machinefiles'));
            await visitor.click(button('Browse templates', { exact: false }));
            await remade(visitor, engine);
            fresh = await whole(visitor);
            ended.shift()?.();
            await settled(visitor);
            [end, heard] = [await whole(visitor), here.heard.size];
        });

        // Then - its own page, which the look at the one before does not change
        expect(fresh).toContain('Spwn never sees your password.');
        expect(end).toBe(fresh);
        expect(heard).toBe(0);
    });
});
