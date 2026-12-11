import { button, component } from '@jterrazz/test';
import type { Navigation } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type { Call, Engine, Space } from '../../application/gateway/engine.ts';
import type { Shell } from '../../application/gateway/shell.ts';
import { working } from '../../application/gateway/work.ts';
import { compose } from '../compose.ts';

// value: the work the proofs begin in: a work that fails fails the proof that began it.
const work = working((error) => {
    throw error;
});

// value: a tree that lists the Overview of the Machine space, the page a first launch opens.
const LISTED: Navigation<Space> = {
    agent: [],
    machine: [
        { entries: [{ label: 'Overview', mark: 'grid', nested: false, page: 'machine/overview' }] },
    ],
    os: [],
};

// value: the label of the button the engine hands for quitting it, which asks the owner yes before it is made.
const QUIT = 'Quit the engine';

// value: an engine that runs, lists nothing, reads every page as refused with Quit as its remedy, and holds each call.
function quitting(calls: Call[]): Engine {
    return {
        act: async (call) => {
            calls.push(call);
            return await Promise.resolve({ says: 'Done.', state: 'done' as const });
        },
        follow: (heard) => {
            heard({ state: 'running' });
            return () => undefined;
        },
        list: (heard) => {
            heard([]);
            return () => undefined;
        },
        navigate: (heard) => {
            heard(LISTED);
            return () => undefined;
        },
        plan: async () =>
            await Promise.resolve({ state: 'refused' as const, why: 'no plan is read here' }),
        read: (_page, _asked, heard) => {
            heard({
                remedy: {
                    asks: { kind: 'yes' },
                    call: 'engine.quit',
                    kind: 'call',
                    label: QUIT,
                    weight: 'primary',
                },
                state: 'unread',
                why: 'the engine is asked to quit',
            });
            return () => undefined;
        },
    };
}

describe('composed', () => {
    // invariant: the window compose opens asks each call's question in the name of the app its shell names: the
    // invariant: release's Spwn asks "Quit Spwn?", next's Spwn Next asks "Quit Spwn Next?" (plan amendment 191,
    // invariant: NEXT-NAMES read finding 1).
    test.each(['Spwn', 'Spwn Next'])(
        '%s: the window compose opens asks the question of a call in the name of its app',
        async (app) => {
            // Given - the desktop composed over the shell of the channel's app, and an engine whose page hands Quit
            const calls: Call[] = [];
            const shell: Shell = {
                allow: () => undefined,
                app,
                drawn: () => undefined,
                keep: () => undefined,
                kept: () => undefined,
                system: 'macos',
            };
            const desktop = compose(shell, work, quitting(calls));

            // When - it is opened in a page, and Quit is pressed
            const result = await component.render(
                (container) => {
                    container.id = 'desktop';
                    return desktop.open(container.ownerDocument);
                },
                async (visitor) => {
                    await visitor.click(button(QUIT));
                },
            );

            // Then - the question names that app, never another, and nothing is made before the owner's yes
            expect({
                asked: result.content.text.includes(`Quit ${app}?`),
                calls: calls.length,
                other: result.content.text.includes(app === 'Spwn' ? 'Spwn Next' : 'Quit Spwn?'),
            }).toStrictEqual({ asked: true, calls: 0, other: false });
        },
    );
});
