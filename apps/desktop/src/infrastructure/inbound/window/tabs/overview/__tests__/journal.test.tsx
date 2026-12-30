import { button, component, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { fixture } from '../../extensions/__tests__/demo.ts';
import { drawn, heard } from '../../extensions/__tests__/drawn.tsx';
import { History } from '../journal.tsx';

const NOW = Date.parse('2026-12-13T10:00:00Z');

describe('journal', () => {
    test('a machine whose old lines name no machine says so, and opens the whole Journal', async () => {
        // Given - acts on machines whose lines name none
        const lines = ['machines.start', 'machines.stop'].map((who, n) => ({
            at: NOW - n * 60_000,
            duration: 1000,
            what: who,
            where: '',
            who,
        }));
        const got = heard();
        const history = (
            <History journal={lines} local={false} now={NOW} place="domekitchen-linux" />
        );
        const result = await component.render(
            drawn(history, fixture('drawn'), got),
            async (visitor) => {
                await visitor.see(
                    content('Nothing under its name. The Journal has lines that name no machine.'),
                );
                await visitor.click(button('All in Journal'));
            },
        );

        // Then - it claims no empty history, and the Journal is not filtered by a name no line has
        expect(result.content.text).not.toContain('Nothing yet.');
        expect(got.opened).toStrictEqual([{ page: 'journal', query: {} }]);
    });
});
