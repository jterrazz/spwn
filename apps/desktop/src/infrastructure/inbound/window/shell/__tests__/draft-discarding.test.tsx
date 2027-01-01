import { button, component, content, field } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { Drafting, engineOf } from './drafted.tsx';

const SAVED = 'spwn-machinefiles-v1';
const OPEN = 'spwn-machinefile-open-v1';

describe('draft-discarding', () => {
    test('a saved draft is thrown away only once its person says so', async () => {
        // Given - a saved draft
        localStorage.clear();
        const { fleet } = engineOf();
        const left: (null | string)[] = [];
        await component.render(<Drafting fleet={fleet} />, async (visitor) => {
            await visitor.fill(field('Draft name'), 'sketch');
            await visitor.click(button('Save draft'));

            // When - the question is left, then answered
            await visitor.click(button('Delete sketch'));
            await visitor.see(content('Delete the draft sketch?'));
            await visitor.click(button('Cancel'));
            left.push(localStorage.getItem(SAVED));
            await visitor.click(button('Delete sketch'));
            await visitor.click(button('Delete'));
            await visitor.see(content('No drafts yet'));
        });

        // Then - this Mac kept it until then, and keeps nothing of it now
        expect(left[0]).toContain('sketch');
        expect(localStorage.getItem(SAVED)).toBe('{}');
        expect(localStorage.getItem(OPEN)).toBeNull();
    });

    test('what was typed since a draft was saved stays open when the saved one is thrown away', async () => {
        // Given - a saved draft with a change on top
        localStorage.clear();
        const { fleet } = engineOf();
        await component.render(<Drafting fleet={fleet} />, async (visitor) => {
            await visitor.fill(field('Draft name'), 'sketch');
            await visitor.click(button('Save draft'));
            await visitor.fill(field('RAM'), '16G');

            // When - the saved one goes
            await visitor.click(button('Delete sketch'));
            await visitor.click(button('Delete'));
            await visitor.see(content('Left open · Resume draft'));
        });

        // Then - the change is kept, and the saved one is not
        expect(localStorage.getItem(SAVED)).toBe('{}');
        expect(localStorage.getItem(OPEN)).toContain('16G');
    });

    test('the draft left open is thrown away with its name', async () => {
        // Given - a draft nobody saved
        localStorage.clear();
        const { fleet } = engineOf();
        await component.render(<Drafting fleet={fleet} />, async (visitor) => {
            await visitor.fill(field('Draft name'), 'loose');
            await expect.poll(() => localStorage.getItem(OPEN)).toContain('loose');

            // When - it is deleted from the shelf
            await visitor.click(button('Delete the draft left open'));
            await visitor.click(button('Delete'));
            await visitor.see(content('No drafts yet'));
        });

        // Then - a restart opens on nothing
        expect(localStorage.getItem(OPEN)).toBeNull();
    });
});
