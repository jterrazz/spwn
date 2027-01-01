import { component, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { JournalEntry } from '../../../../../../application/fleet/model.ts';
import { fixture } from '../../../tabs/extensions/__tests__/demo.ts';
import { drawn, heard } from '../../../tabs/extensions/__tests__/drawn.tsx';
import { Recent } from '../start.tsx';

const NOW = Date.parse('2026-12-13T10:00:00Z');

const entry = (minutes: number, who: string, more: Partial<JournalEntry> = {}): JournalEntry => ({
    at: NOW - minutes * 60_000,
    call: who,
    duration: 1000,
    result: 'done',
    what: who,
    where: 'lab',
    who,
    ...more,
});

const asker = { creation: 'dev@20261130T000000Z', name: 'dev' };

describe('start', () => {
    test('calls refused to a machine push no action of the owner out of the recent ones', async () => {
        // Given - a machine the owner stopped, then an act of dev and three refusals of it
        const entries = [
            entry(9, 'machines.stop'),
            entry(5, 'machines.start', { asker }),
            ...[3, 2, 1].map((minutes) =>
                entry(minutes, 'machines.delete', { asker, result: 'refused' }),
            ),
        ];

        // When - the recent actions are drawn
        const result = await component.render(
            drawn(<Recent entries={entries} now={NOW} />, fixture('drawn'), heard()),
            async (visitor) => {
                await visitor.see(content('Recent actions'));
            },
        );

        // Then - the act of dev and the owner's are there, and no refusal
        expect(result.content.text).toMatch(/machine dev started lab[\s\S]*Stopped lab/u);
        expect(result.content.text).not.toContain('could not');
    });
});
