import { button, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { ASIDE } from '../__setup__/refusals.ts';
import { website } from '../website.specification.ts';

// value: the window's sentence of the engine's refusal of its memory's shape.
const MEMORY_SAID =
    "Spwn Next's engine refused to open: the memory holds another shape than this build's, so this build neither reads it nor writes over it: memory.db: shape 1481566552, and this build reads 3790232164. To repair it: start fresh: quit Spwn, move memory.db out of its folder, and open Spwn again, which makes an empty memory.";

// value: the page an engine that does not run is met on: the Overview of Machine, with its refusal read.
function refused(named: string): string {
    return `/proof.html?source=engine&refused=${named}&page=machine/overview`;
}

describe('refused', () => {
    test('an engine that refused its memory says why and how to repair it, and a fresh memory is set aside only on the yes', async () => {
        // Given - an engine that refused its memory as one of another shape
        const result = await website.visit(refused('memory'), async (visitor) => {
            // When - its refusal is read, the fresh memory asked, then the yes given
            await visitor.see(content(MEMORY_SAID, { exact: false }));
            await visitor.click(button('Start with a fresh memory'));
            await visitor.see(content('Spwn Next moves memory.db aside', { exact: false }));
            await visitor.click(button('Move it aside and start'));
            await visitor.see(content(ASIDE, { exact: false }));
        });

        // Then - the refusal in its words, never only "reopen", then the name the memory took beside itself
        expect(result.content.text).toContain(
            `memory.db was set aside as ${ASIDE}. The engine starts again with an empty memory.`,
        );
        expect(result.content.text).not.toContain('Quit and reopen');
        expect(result.errors.text).toBe('');
    });

    test('a fresh memory asked then left moves nothing', async () => {
        // Given - an engine that refused its memory as one of another shape
        const result = await website.visit(refused('memory'), async (visitor) => {
            // When - the fresh memory is asked, then Cancel pressed
            await visitor.click(button('Start with a fresh memory'));
            await visitor.click(button('Cancel'));
            await visitor.see(button('Start with a fresh memory'));
        });

        // Then - nothing was set aside, and the refusal still says why
        expect(result.content.text).toContain(MEMORY_SAID);
        expect(result.content.text).not.toContain('set aside as');
        expect(result.errors.text).toBe('');
    });

    test('another refusal of the engine says its words and its repair, and offers no fresh memory', async () => {
        // Given - an engine that refused its start for a folder that is not its own
        const result = await website.visit(refused('foreign'), async (visitor) => {
            // When - its refusal is read
            await visitor.see(
                content('To repair it: move aside what stands at that place', { exact: false }),
            );
        });

        // Then - its words, and no button that moves anything
        expect(result.content.text).toContain(
            "Spwn Next's engine refused to open: a folder the engine works in is not spwn-next's own: /Users/you/.local/state/spwn-next: /Users/you/.local/state is not a folder. To repair it: move aside what stands at that place, then open Spwn again: the engine makes its own folder there.",
        );
        expect(result.content.text).not.toContain('Start with a fresh memory');
        expect(result.content.text).not.toContain('Quit and reopen');
        expect(result.errors.text).toBe('');
    });
});
