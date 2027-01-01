import { button, component, content, disabled, field } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Route } from '../../../../../application/routes/route.ts';
import { DONE, Drafting, engineOf, foretold, OWN, TEAM } from './drafted.tsx';

const KEPT = 'Kept on this Mac.';

describe('draft-saving', () => {
    test('nothing can be pressed before the whole preview is there, and one folder asks for no choice', async () => {
        // Given - one folder, and an engine that has not answered
        localStorage.clear();
        const { fleet, plans } = engineOf();
        const choices: number[] = [];
        await component.render(<Drafting fleet={fleet} />, async (visitor) => {
            await visitor.click(button('Save to a folder'));
            await visitor.see(content('Checking this file…'));

            // Then - only its answer lets the file be written
            await visitor.see(disabled(button('Save')));
            choices.push(document.querySelectorAll('.st-into select').length);
            plans[0]?.resolve(foretold('one'));
            await visitor.see(content('summary: one'));
            await visitor.see(button('Save'));
        });
        expect(choices).toStrictEqual([0]);
        expect(plans.map(({ name }) => name)).toStrictEqual(['developer-custom']);
    });

    test('an answer about a folder or a name no longer asked is let go', async () => {
        // Given - a file asked in one folder, then in another
        localStorage.clear();
        const { fleet, plans } = engineOf([OWN, TEAM]);
        const seen: string[] = [];
        await component.render(<Drafting fleet={fleet} />, async (visitor) => {
            await visitor.click(button('Save to a folder'));
            await visitor.select(field('Folder'), 'machines');

            // When - the second is answered before the first
            await expect.poll(() => plans.length).toBe(2);
            plans[1]?.resolve(foretold('second'));
            await visitor.see(content('summary: second'));
            plans[0]?.resolve(foretold('first'));
            await visitor.hover(button('Cancel'));
            seen.push(document.body.textContent);
        });

        // Then - what is shown is what was asked last
        expect(plans.map(({ name }) => name)).toStrictEqual([
            'developer-custom',
            '@machines/developer-custom',
        ]);
        expect(seen[0]).toContain('summary: second');
        expect(seen[0]).not.toContain('summary: first');
    });

    test('a file that changed since it was read is shown again, and written only by a second press', async () => {
        // Given - a preview that no longer holds as it is written
        localStorage.clear();
        const { fleet, plans, writes } = engineOf();
        const opened: Route[] = [];
        const pressed: number[] = [];
        await component.render(<Drafting fleet={fleet} opened={opened} />, async (visitor) => {
            await visitor.click(button('Save to a folder'));
            plans[0]?.resolve(foretold('old'));
            await visitor.click(button('Save'));
            writes[0]?.resolve({ kind: 'refused', said: 'moved', stale: true });

            // When - the new one is read, then pressed
            await expect.poll(() => plans.length).toBe(2);
            await visitor.see(disabled(button('Save')));
            plans[1]?.resolve(foretold('new'));
            await visitor.see(content('press Save again', { exact: false }));
            pressed.push(writes.length);
            await visitor.click(button('Save'));
            writes[1]?.resolve(DONE);
            await expect.poll(() => opened.length).toBe(1);
        });

        // Then - nothing was written by itself, each writing is held to what was on the screen, and the page of the file opens
        expect(pressed).toStrictEqual([1]);
        expect(writes.map(({ inputs }) => inputs.seen)).toStrictEqual(['old', 'new']);
        expect(opened).toStrictEqual([{ id: '@yours/developer-custom', page: 'machinefile' }]);
    });

    test('a saved draft stays through a refusal, and leaves the drafts once its file is written', async () => {
        // Given - a draft kept under a name, and a writing that is refused
        localStorage.clear();
        const { fleet, plans, writes } = engineOf();
        const refused: (null | string)[] = [];
        await component.render(<Drafting fleet={fleet} />, async (visitor) => {
            await visitor.fill(field('Draft name'), 'sketch');
            await visitor.click(button('Save draft'));
            await visitor.see(content(KEPT));
            await visitor.click(button('Save to a folder'));
            plans[0]?.resolve(foretold('one'));
            await visitor.click(button('Save'));
            writes[0]?.resolve({ beside: 'name', kind: 'refused', said: 'Taken.' });
            await visitor.see(content('Taken.'));
            refused.push(localStorage.getItem('spwn-machinefiles-v1'));

            // When - another name is written
            await visitor.fill(field('Name'), 'other');
            await expect.poll(() => plans.length).toBe(2);
            plans[1]?.resolve(foretold('two'));
            await visitor.click(button('Save'));
            writes[1]?.resolve(DONE);
            await visitor.see(content('No drafts yet'));
        });

        // Then - it was there after the refusal, and nothing of it is left
        expect(refused[0]).toContain('sketch');
        expect(localStorage.getItem('spwn-machinefiles-v1')).toBe('{}');
        expect(localStorage.getItem('spwn-machinefile-open-v1')).toBeNull();
    });

    test('a draft another window changed while its preview was open is not what was written, and stays', async () => {
        // Given - a saved draft being written from this window
        localStorage.clear();
        const { fleet, plans, writes } = engineOf();
        const opened: Route[] = [];
        await component.render(<Drafting fleet={fleet} opened={opened} />, async (visitor) => {
            await visitor.fill(field('Draft name'), 'sketch');
            await visitor.click(button('Save draft'));
            await visitor.click(button('Save to a folder'));
            plans[0]?.resolve(foretold('one'));
            await visitor.click(button('Save'));

            // When - another window saves it with another text before the answer
            const key = 'spwn-machinefiles-v1';
            const now = (localStorage.getItem(key) ?? '').replaceAll('Write code', 'Draw maps');
            localStorage.setItem(key, now);
            globalThis.dispatchEvent(new StorageEvent('storage', { key }));
            writes[0]?.resolve(DONE);
            await expect.poll(() => opened.length).toBe(1);
        });

        // Then - the text nobody wrote to a folder is still kept
        expect(localStorage.getItem('spwn-machinefiles-v1')).toContain('Draw maps');
    });

    test('a writing its person stopped looking at says how it ended, and opens nothing', async () => {
        // Given - a file being written, then left
        localStorage.clear();
        const { fleet, plans, writes } = engineOf();
        const [opened, said]: [Route[], string[]] = [[], []];
        await component.render(
            <Drafting fleet={fleet} opened={opened} said={said} />,
            async (visitor) => {
                await visitor.click(button('Save to a folder'));
                plans[0]?.resolve(foretold('one'));
                await visitor.click(button('Save'));
                await visitor.click(button('Cancel'));
                writes[0]?.resolve(DONE);
                await expect.poll(() => said.length).toBe(1);
            },
        );

        // Then - the page under it is left alone
        expect(opened).toStrictEqual([]);
    });
});
