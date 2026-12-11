import { component } from '@jterrazz/test';
import type { Navigation } from '@spwn/core/extension/display';
import { createElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Space } from '../../../../application/gateway/engine.ts';
import { START } from '../../../../application/navigation/state.ts';
import { heard, NO_OPERATIONS } from '../../../../application/operations/state.ts';
import type { Operation, Operations } from '../../../../application/operations/state.ts';
import { Named } from '../engine-line.ts';
import { Page } from '../main.tsx';
import { cancelling, makingPages, Placed, skeletoned, unlisted } from '../placed.tsx';
import { Tray } from '../tray.tsx';

// value: the window of the release's app, which every part of the window is drawn in.
const inWindow = component.wrap((ui) => createElement(Named.Provider, { value: 'Spwn' }, ui));

function made(name: string, state: string): Operation {
    return {
        by: 'owner',
        call: 'machines.create',
        cancellable: true,
        id: `op-${name}`,
        label: `Making ${name}`,
        started: 0,
        state,
        steps: [],
        target: { kind: 'machine', name },
    };
}

function fed(...operations: readonly Operation[]): Operations {
    let held = NO_OPERATIONS;
    for (const operation of operations) {
        held = heard(held, { kind: 'changed', operation });
    }
    return held;
}

const TREE: Navigation<Space> = {
    agent: [],
    machine: [
        {
            entries: [{ label: 'dev', mark: 'machine', nested: false, page: 'machine/dev' }],
            title: 'Machines',
        },
    ],
    os: [],
};

const HANDLING = { cancel: () => undefined, forget: () => undefined, why: () => undefined };

describe('placed', () => {
    test('a machine being made is listed under the machines at once, and the engine’s own entry is never doubled', () => {
        // Given - web being made, and dev, already listed, being made again
        const made2 = makingPages(fed(made('web', 'running'), made('dev', 'running')));

        // When - the tree is drawn with them, and a tree with no group of machines
        const pages = skeletoned(TREE, made2).machine.flatMap((group) =>
            group.entries.map((one) => one.page),
        );
        const bare = skeletoned({ agent: [], machine: [], os: [] }, made2).machine.map(
            (group) => group.title,
        );

        // Then - dev once, then web; a group of the machines made for a tree that had none
        expect([pages, bare]).toStrictEqual([['machine/dev', 'machine/web'], ['Machines']]);
    });

    test('the page of a machine draws its make with Cancel, and a failed make with Dismiss in place of it', async () => {
        // Given - web being made, and lab whose make failed
        const operations = fed(made('web', 'running'), made('lab', 'failed'));

        // When - each one's page is drawn
        const web = await inWindow.render(
            createElement(Placed, { handling: HANDLING, operations, page: 'machine/web' }),
        );
        const lab = await inWindow.render(
            createElement(Placed, { handling: HANDLING, operations, page: 'machine/lab/overview' }),
        );

        // Then - web's progress and its Cancel; lab's failure and its Dismiss
        expect([
            web.html.text.includes('Making web'),
            web.html.text.includes('Cancel'),
            lab.html.text.includes('It failed'),
            lab.html.text.includes('Dismiss'),
            lab.html.text.includes('Making web'),
        ]).toStrictEqual([true, true, true, true, false]);
    });

    // invariant: the page of a machine being made that the engine has not read draws the page skeleton under the make's
    // invariant: words, never "not read" (JUDGEMENT-2026-12-05 section 1.6, L4).
    test('the page of a machine being made is its skeleton while unread, never a page not read', async () => {
        // Given - dev being made, its page refused by the engine as not read yet
        const hands = {
            act: () => undefined,
            again: () => undefined,
            pending: [],
            pick: () => undefined,
        };
        const page = {
            hands,
            line: { state: 'running' } as const,
            navigation: TREE,
            read: { state: 'unread', why: 'its guest is not read' } as const,
            state: { ...START, page: 'machine/dev' },
        };

        // When - the page is drawn while dev is being made, and with nothing being made
        const making = await inWindow.render(
            createElement(Page, { ...page, making: made('dev', 'running') }),
        );
        const plain = await inWindow.render(createElement(Page, page));

        // Then - the skeleton says the make; without it, the engine's words are said
        expect([
            making.html.text.includes('Making dev'),
            making.html.text.includes('its guest is not read'),
            plain.html.text.includes('its guest is not read'),
        ]).toStrictEqual([true, false, true]);
    });

    // invariant: LA-L4 findings 1 and 5: the tree draws a make only on a row it added, named as the owner typed it.
    test('a skeleton row is added only for a machine the engine does not list, by the name typed', () => {
        // Given - web, typed Web Server, and dev, which the engine lists, both being made
        const made2 = makingPages(fed(made('web', 'running'), made('dev', 'running')));
        const named = new Map([['op-web', 'Web Server']]);

        // When - the rows to draw as skeletons are read, and the tree drawn with them
        const bare = [...unlisted(TREE, made2).keys()];
        const labels = skeletoned(TREE, made2, named).machine.flatMap((group) =>
            group.entries.map((one) => one.label),
        );

        // Then - web alone is a skeleton, said by the name typed; dev keeps the engine's row
        expect([bare, labels]).toStrictEqual([['machine/web'], ['dev', 'Web Server']]);
    });

    // invariant: LA-L4 finding 5: Cancel is drawn only for an operation the engine says can be cancelled.
    test('an operation the engine cannot cancel draws no Cancel', async () => {
        // Given - web being made, which the engine says cannot be cancelled
        const operations = fed({ ...made('web', 'running'), cancellable: false });

        // When - its page is drawn
        const web = await inWindow.render(
            createElement(Placed, { handling: HANDLING, operations, page: 'machine/web' }),
        );

        // Then - its progress, with no Cancel
        expect([
            web.html.text.includes('Making web'),
            web.html.text.includes('Cancel'),
        ]).toStrictEqual([true, false]);
    });

    // invariant: LA-L4 finding 5: the tray counts what runs, never what ended while it watched.
    test('the tray counts the operations that run, not the ones it lists that ended', async () => {
        // Given - web being made, and lab whose make ended while the window watched
        const operations = fed(made('web', 'running'), made('lab', 'done'));

        // When - the tray is drawn
        const tray = await inWindow.render(
            createElement(Tray, { handling: HANDLING, operations, show: () => undefined }),
        );

        // Then - it counts one
        expect(tray.html.text).toContain('aria-label="In progress: 1"');
    });

    test('cancel asks the engine operations.cancel of the operation’s id, after a plain yes', () => {
        // Given - web being made
        const web = made('web', 'running');

        // Then - its Cancel is the engine's cancel of its id, asking a yes
        expect(cancelling(web)).toStrictEqual({
            arguments: { id: 'op-web' },
            asks: { kind: 'yes' },
            call: 'operations.cancel',
            kind: 'call',
            label: 'Cancel Making web',
            weight: 'danger',
        });
    });
});
