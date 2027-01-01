import { button, component, content, field } from '@jterrazz/test';
import { describe, expect, test, vi } from 'vitest';

import { documents } from '../../../../../composition/documents.ts';
import { savedKept } from '../kept.ts';
import { Drafting, engineOf } from './drafted.tsx';

const SAVED = 'spwn-machinefiles-v1';
const ASIDE = 'spwn-machinefiles-unread-v1';
const DOC = { kind: 'machinefile', summary: 'One.' };
const shut = (): never => {
    throw new DOMException('no room', 'QuotaExceededError');
};

describe('kept', () => {
    test('a draft left open is there again after the app restarts, with its name and its text', async () => {
        // Given - a draft nobody saved, in an app that quits
        localStorage.clear();
        const { fleet } = engineOf();
        await component.render(<Drafting fleet={fleet} />, async (visitor) => {
            await visitor.fill(field('Draft name'), 'loose');
            await visitor.click(button('YAML'));
            await visitor.fill(field('YAML'), 'kind: machinefile # half');
        });

        // When - it starts again
        const names: string[] = [];
        await component.render(<Drafting fleet={fleet} />, async (visitor) => {
            await visitor.see(content('Left open · Resume draft'));
            names.push(
                ...Array.from(
                    document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
                        '[aria-label="Draft name"], textarea[aria-label="YAML"]',
                    ),
                    (one) => one.value,
                ),
            );
        });

        // Then - even text that was not checked yet is back
        expect(names).toStrictEqual(['kind: machinefile # half', 'loose']);
    });

    test('a Mac with no room left says that the draft is not kept', async () => {
        // Given - storage that takes nothing
        localStorage.clear();
        const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(shut);
        const { fleet } = engineOf();
        const said: (null | string)[] = [];
        await component.render(<Drafting fleet={fleet} />, async (visitor) => {
            // When - a draft is changed, then saved
            await visitor.fill(field('Draft name'), 'sketch');
            await visitor.see(content('This draft could not be kept.', { exact: false }));
            await visitor.click(button('Save draft'));
            said.push(document.querySelector('.st-card [role="status"]')?.textContent ?? null);
        });
        full.mockRestore();

        // Then - it is never said to be kept
        expect(said).toStrictEqual([
            'This draft could not be kept. Save it to a folder before you quit.',
        ]);
    });

    test('storage that cannot be reached opens the editor, and says that drafts could not be read', async () => {
        // Given - storage that answers nothing
        const closed = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(shut);
        const { fleet } = engineOf();

        // When - the window opens
        const drawn = await component.render(<Drafting fleet={fleet} />);
        closed.mockRestore();

        // Then - it is no empty shelf without a word
        expect(drawn.content.text).toContain('Some drafts could not be read.');
    });

    test('drafts that cannot be read are put aside whole, and the others are still there', () => {
        // Given - one good draft and one of a shape nobody knows
        localStorage.clear();
        const text = JSON.stringify({ bad: { doc: 4 }, good: { doc: DOC, origin: 'blank' } });
        localStorage.setItem(SAVED, text);

        // When - they are read
        const { saved, unread } = savedKept(documents);

        // Then - nothing was lost in silence
        expect(Object.keys(saved)).toStrictEqual(['good']);
        expect(unread).toBe(true);
        expect(localStorage.getItem(ASIDE)).toBe(text);
    });

    test('a draft saved in another window is listed here, and saving here keeps both', async () => {
        // Given - a window open before the other saved
        localStorage.clear();
        const { fleet } = engineOf();
        await component.render(<Drafting fleet={fleet} />, async (visitor) => {
            localStorage.setItem(SAVED, JSON.stringify({ theirs: { doc: DOC, origin: 'blank' } }));
            globalThis.dispatchEvent(new StorageEvent('storage', { key: SAVED }));
            await visitor.see(button('Open theirs'));

            // When - a draft is saved here
            await visitor.fill(field('Draft name'), 'ours');
            await visitor.click(button('Save draft'));
            await visitor.see(button('Open ours'));
        });

        // Then - neither window wrote over the other
        expect(Object.keys(savedKept(documents).saved)).toStrictEqual(['theirs', 'ours']);
    });
});
