import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import type { EngineLine, Navigation } from '../../../../application/gateway/engine.ts';
import { opened, START, switched } from '../../../../application/navigation/state.ts';
import type { Navigated } from '../../../../application/navigation/state.ts';
import { Page, Top } from '../main.tsx';

const NAVIGATION: Navigation = {
    agent: [
        {
            entries: [{ label: 'Overview', mark: 'grid', nested: false, page: 'agent/overview' }],
            title: undefined,
            unread: undefined,
        },
    ],
    machine: [
        {
            entries: [{ label: 'Overview', mark: 'grid', nested: false, page: 'machine/overview' }],
            title: undefined,
            unread: undefined,
        },
    ],
    os: [],
};

const RUNNING: EngineLine = { state: 'running', version: 'dev' };

const still = (): void => undefined;

function top(state: Navigated): string {
    return renderToStaticMarkup(createElement(Top, { act: still, navigation: NAVIGATION, state }));
}

function page(state: Navigated, line: EngineLine): string {
    return renderToStaticMarkup(createElement(Page, { line, navigation: NAVIGATION, state }));
}

describe('main', () => {
    test('says where the open page is, and offers back only when a page is behind', () => {
        // Given - the first page, then Agent opened from it
        const first = top(START);
        const second = top(switched(START, 'agent'));

        // Then - the path is the space then the page; back is off at first and on after a move
        expect(first).toContain('<div class="crumb"><span>Machine</span>');
        expect(first).toContain('<button aria-label="Back (⌘[)" class="ib" disabled=""');
        expect(second).toContain('<div class="crumb"><span>Agent</span>');
        expect(second).toContain('<button aria-label="Back (⌘[)" class="ib" title="Back (⌘[)"');
    });

    test('draws Find and the inbox as what this build does not open', () => {
        // Given - the top bar of the first page
        const drawn = top(START);

        // Then - both say they are not built, and are marked as doing nothing
        expect(drawn).toContain(
            '<button aria-disabled="true" class="find" title="Find is not built yet"',
        );
        expect(drawn).toContain(
            '<button aria-disabled="true" aria-label="Inbox" class="ib" title="The inbox is not built yet"',
        );
    });

    test('a page says it is not built yet, under its own name, and shows no sample', () => {
        // Given - the first page of Agent, the engine running
        const drawn = page(switched(START, 'agent'), RUNNING);

        // Then - its head and its plain state name it, and nothing of the engine is said
        expect(drawn).toContain('<h3>Overview</h3><p>Agent · not built yet</p>');
        expect(drawn).toContain('<b>Overview is not built yet</b>');
        expect(drawn).not.toContain('class="nb"');
    });

    test('a page says the whole sentence of an engine that does not run', () => {
        // Given - the first page, and no engine answering
        const drawn = page(START, { at: '/Users/you/engine.sock', state: 'absent' });

        // Then - the sentence of the engine stands above the plain state
        expect(drawn).toContain(
            '<div class="nb" data-engine="absent"><span class="idot"></span><div><b>No engine</b><span>No engine answers at /Users/you/engine.sock. Open Spwn to start it.</span></div></div>',
        );
    });

    test('a page nothing opens any more says so', () => {
        // Given - a kept page of a machine the engine lists no more
        const drawn = page(opened(START, 'machine/vm:studio/gone'), RUNNING);

        // Then - it says nothing opens it, and names no machine
        expect(drawn).toContain('<b>Nothing opens this page any more</b>');
        expect(drawn).not.toContain('gone');
    });
});
