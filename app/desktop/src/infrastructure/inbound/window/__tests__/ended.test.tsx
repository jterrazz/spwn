import { component } from '@jterrazz/test';
import { createElement } from 'react';
import { describe, expect, test } from 'vitest';

import { Output } from '../ended.tsx';

describe('ended', () => {
    // invariant: a command that runs says what it waits on, as a status, and nothing of a run before (QA-FINAL-B's F4).
    test('a command that runs says what it waits on, in place of how the last one ended (F4)', async () => {
        // Given - a command waiting on dev while dev starts, after one that ended with 3

        // When - what it wrote is drawn
        const result = await component.render(
            createElement(Output, {
                ran: { cut: false, ended: false, exit: 3, output: '', said: '', state: 'ran' },
                says: 'dev is starting: the command runs once it is up.',
            }),
        );

        // Then - what it waits on is said as a status, and nothing of the last run
        expect(result.html.text).toContain(
            '<p class="ran-said" role="status">dev is starting: the command runs once it is up.</p>',
        );
        expect(result.html.text).not.toContain('Exited with 3.');
    });
});
