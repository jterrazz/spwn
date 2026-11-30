import { content, heading, table, within } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';

// value: the desktop as a build of development draws it with `--source engine`: the adapter of the engine of this
// value: tree, over the socket its recording plays, the one `app/specs` writes from what the program answers.
const ENGINE = '/proof.html?source=engine&page=machine/activity';

describe('engine', () => {
    test('draws Activity as the engine answered it: a row per machine, the stopped one not read, and no demo', async () => {
        // Given - the desktop on the engine of this tree, opened on Activity
        const result = await website.visit(ENGINE, async (visitor) => {
            // When - its rows by machine are drawn
            await visitor.see(heading('Activity'));
            await visitor.see(within(table('By machine'), content('lab')));
        });

        // Then - the page says what the engine said and whose figures they are, and draws nothing of the demo
        expect(result.content.text).toContain('All machines · the figures of dev · last 6 min');
        expect(result.content.text).toContain('Linux workspace · on This Mac');
        expect(result.content.text).toMatch(/never sampled[\s\S]*Not read/v);
        expect(result.content.text).not.toMatch(/Demo|linux-dev/v);
        expect(result.errors.text).toBe('');
    });
});
