import { component } from '@jterrazz/test';
import type { Navigation, PageRead } from '@spwn/core/extension/display';
import { createElement } from 'react';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { EngineLine, Space } from '../../../../application/gateway/engine.ts';
import { START } from '../../../../application/navigation/state.ts';
import { Page, Top } from '../main.tsx';

// value: the line of an engine nobody answers for, at its socket.
const GONE: EngineLine = { at: '/Users/you/engine.sock', state: 'absent' };

// value: a tree never read, as the desktop draws it while no engine answers: it lists no Overview.
const UNREAD: Navigation<Space> = {
    agent: [],
    machine: [{ entries: [], title: 'Machines', unread: { why: 'no engine answers' } }],
    os: [],
};

// value: a tree that lists the Overview of the Machine space.
const LISTED: Navigation<Space> = {
    agent: [],
    machine: [
        { entries: [{ label: 'Overview', mark: 'grid', nested: false, page: 'machine/overview' }] },
    ],
    os: [],
};

const still = (): void => undefined;

async function rendered(drawn: ReactElement): Promise<string> {
    const result = await component.render(drawn);
    return result.html.text;
}

async function page(navigation: Navigation<Space>, read: PageRead): Promise<string> {
    return await rendered(
        createElement(Page, {
            hands: { act: still, again: still, pending: [], pick: still },
            line: GONE,
            navigation,
            read,
            state: START,
            told: { says: '', state: 'none' },
        }),
    );
}

describe('page', () => {
    test('with no engine answering and no tree read, the open page says it is not read, never that nothing opens it', async () => {
        // Given - a first launch where no engine started: the tree never read, so it lists no Overview
        const body = await page(UNREAD, { state: 'loading' });
        const crumb = await rendered(
            createElement(Top, { act: still, line: GONE, navigation: UNREAD, state: START }),
        );

        // Then - the body and the path say no engine read it, and nothing says the page went away
        expect(body).toContain(
            "<b>No engine to read it</b><span>This page is read once Spwn Next's engine answers.</span>",
        );
        expect(body).not.toContain('any more');
        expect(crumb).toContain('<b>Not read</b>');
        expect(crumb).not.toContain('Not found');
    });

    test('a kept page that held nothing says when no engine answers that nothing was listed when it was last read', async () => {
        // Given - the first page, read empty, then kept as no engine answers
        const drawn = await page(LISTED, {
            document: { blocks: [], says: '' },
            kept: true,
            state: 'read',
        });

        // Then - it never says the engine reads it now
        expect(drawn).toContain(
            '<b>Nothing in Overview yet</b><span>Nothing was listed when the engine last read it.</span>',
        );
        expect(drawn).not.toContain('The engine read it, and lists nothing.');
    });
});
