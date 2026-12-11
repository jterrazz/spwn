import { component } from '@jterrazz/test';
import type { PageRead } from '@spwn/core/extension/display';
import { createElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Engine } from '../../../../application/gateway/engine.ts';
import type { Shell } from '../../../../application/gateway/shell.ts';
import { working } from '../../../../application/gateway/work.ts';
import { AROUND, opened } from '../../../../application/navigation/state.ts';
import { desk } from '../desk.ts';
import { Desktop } from '../desktop.tsx';

const work = working((error) => {
    throw error;
});

// value: the Guide as an engine answers it: one notice, over the window.
const GUIDE: PageRead = {
    document: {
        blocks: [{ detail: 'Not granted.', kind: 'notice', title: 'Local Network', tone: 'warn' }],
        says: 'The first launch',
    },
    kept: false,
    state: 'read',
};

// value: an engine that draws the Guide, nothing else, and refuses every call in its own words.
const engine: Engine = {
    act: async (call) =>
        await Promise.resolve({ state: 'refused', why: `refused ${call.target ?? ''}` }),
    follow: () => () => undefined,
    list: () => () => undefined,
    navigate: () => () => undefined,
    plan: async () => await Promise.resolve({ state: 'refused', why: 'no plan is read' }),
    read: (page, _asked, heard) => {
        heard(page === AROUND.guide ? GUIDE : { state: 'absent' });
        return () => undefined;
    },
};

const shell: Shell = {
    app: 'Spwn',
    allow: () => undefined,
    drawn: () => undefined,
    keep: () => undefined,
    kept: () => undefined,
    system: 'macos',
};

describe('told', () => {
    test('what a call became is said above the Guide and its blur, never under them', async () => {
        // Given - the Guide drawn over the window, and a call pressed on it that the engine refuses
        const held = desk(engine, shell, work);
        held.act((state) => opened(state, AROUND.guide));
        held.make({
            asks: { kind: 'none' },
            call: 'permissions.ask',
            kind: 'call',
            label: 'Ask',
            target: 'Local Network',
            weight: 'primary',
        });
        await work.settled();

        // When - the desktop is drawn
        const result = await component.render(
            createElement(Desktop, { held, question: () => undefined, shell }),
        );
        const drawn = result.html.text;
        const veiled = drawn.slice(
            drawn.indexOf('<section class="main"'),
            drawn.indexOf('</section>'),
        );

        // Then - the refusal is drawn after the Guide, out of the veiled window (its layer: window.test.ts)
        expect(veiled).toContain('inert');
        expect(veiled).not.toContain('class="told"');
        expect(drawn.indexOf('class="told"')).toBeGreaterThan(drawn.indexOf('Not granted.'));
        expect(drawn).toContain(
            '<span class="told" data-state="refused" role="status">refused Local Network</span><button aria-label="Dismiss"',
        );
    });
});
