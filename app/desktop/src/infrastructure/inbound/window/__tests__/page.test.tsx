import { component } from '@jterrazz/test';
import type { Navigation, PageRead } from '@spwn/core/extension/display';
import { createElement } from 'react';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { EngineLine, Space } from '../../../../application/gateway/engine.ts';
import { START } from '../../../../application/navigation/state.ts';
import { Named } from '../engine-line.ts';
import { Page, Top } from '../main.tsx';

// value: the window of the release's app, which every part of the window is drawn in.
const inWindow = component.wrap((ui) => createElement(Named.Provider, { value: 'Spwn' }, ui));

// value: the line of an engine nobody answers for, at its socket.
const GONE: EngineLine = { at: '/Users/you/engine.sock', state: 'absent' };

// value: the line of an engine that answers.
const RUNNING: EngineLine = { state: 'running' };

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
    const result = await inWindow.render(drawn);
    return result.html.text;
}

async function page(
    navigation: Navigation<Space>,
    read: PageRead,
    line: EngineLine = GONE,
): Promise<string> {
    return await rendered(
        createElement(Page, {
            hands: { act: still, again: still, pending: [], pick: still },
            line,
            navigation,
            read,
            state: START,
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
            "<b>No engine to read it</b><span>This page is read once Spwn's engine answers.</span>",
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

    test('an unread page with a remedy says why and draws the button the engine handed, with its label, never a command to type (QA-FIX-8 ruling)', async () => {
        // Given - the Overview refused, with the remedy the engine handed for it
        const drawn = await page(
            LISTED,
            {
                marked: 'navigation.fleet-unread',
                remedy: {
                    asks: { kind: 'yes' },
                    call: 'setup.own',
                    kind: 'call',
                    label: 'Make this account the one',
                    weight: 'primary',
                },
                state: 'unread',
                why: 'the machines could not be listed, so no page of a machine could be named',
            },
            RUNNING,
        );

        // Then - the engine's reason and its button, by the engine's label; never a command to type, nor an empty fleet
        expect(drawn).toContain('<b>Overview could not be read</b>');
        expect(drawn).toContain('the machines could not be listed');
        expect(drawn).toContain('Make this account the one');
        expect(drawn).not.toContain('Terminal');
        expect(drawn).not.toContain('lists nothing');
    });

    test('an unread page with no remedy draws no button, even when its sentence holds the marker path (QA-FIX-8 ruling)', async () => {
        // Given - the Overview refused with no remedy, its words naming the marker
        const drawn = await page(
            LISTED,
            {
                marked: 'machine.unmarked',
                state: 'unread',
                why: 'the engine runs machines of its own, on its own tart, only in an account whose owner made the file ~/.config/spwn-next/own-machines, and this home holds none, so nothing of the hypervisor was composed',
            },
            RUNNING,
        );

        // Then - the reason alone, no button and no step of its own
        expect(drawn).toContain('this home holds none');
        expect(drawn).not.toContain('<button');
        expect(drawn).not.toContain('Set up this Mac');
        expect(drawn).not.toContain('Read again');
    });

    test('a refusal with no setup step is said alone, with no button of its own', async () => {
        // Given - the Overview refused for another reason
        const drawn = await page(
            LISTED,
            { marked: 'host.failed', state: 'unread', why: 'tart did not answer' },
            RUNNING,
        );

        // Then - the reason alone
        expect(drawn).toContain('The engine said: tart did not answer');
        expect(drawn).not.toContain('Read again');
    });
});
