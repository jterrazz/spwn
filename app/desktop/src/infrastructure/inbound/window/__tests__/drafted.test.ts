import type { Navigation } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type { Engine, Space } from '../../../../application/gateway/engine.ts';
import type { Shell } from '../../../../application/gateway/shell.ts';
import { working } from '../../../../application/gateway/work.ts';
import { opened } from '../../../../application/navigation/state.ts';
import { desk } from '../desk.ts';

const work = working((error) => {
    throw error;
});

const SHELL: Shell = {
    app: 'Spwn',
    allow: () => undefined,
    drawn: () => undefined,
    keep: () => undefined,
    kept: () => undefined,
    system: 'macos',
};

// value: a tree of Agent with a page of its own, as an engine of the Go program still says it.
const NAVIGATION: Navigation<Space> = {
    agent: [
        {
            entries: [
                { label: 'Overview', mark: 'grid', nested: false, page: 'agent/overview' },
                { label: 'Sandboxes', mark: 'grid', nested: false, page: 'agent/sandboxes' },
            ],
        },
    ],
    machine: [
        {
            entries: [{ label: 'Overview', mark: 'grid', nested: false, page: 'machine/overview' }],
        },
    ],
    os: [],
};

type Spoken = {
    readonly engine: Engine;
    readonly navigation: (navigation: Navigation<Space>) => void;
    readonly read: string[];
};

function spoken(): Spoken {
    const navigations = new Set<(navigation: Navigation<Space>) => void>();
    const read: string[] = [];
    return {
        engine: {
            act: async () => await Promise.resolve({ says: '', state: 'done' }),
            follow: () => () => undefined,
            list: () => () => undefined,
            navigate: (heard) => {
                navigations.add(heard);
                return () => {
                    navigations.delete(heard);
                };
            },
            plan: async () => await Promise.resolve({ state: 'refused', why: 'no plan is read' }),
            read: (page, _asked, heard) => {
                read.push(page);
                heard({ state: 'loading' });
                return () => undefined;
            },
        },
        navigation: (navigation) => {
            for (const heard of navigations) {
                heard(navigation);
            }
        },
        read,
    };
}

describe('drafted', () => {
    test('the spaces Agent and OS each draw one page the desktop writes alone, and the engine is never asked for it', async () => {
        // Given - a desk whose engine gives a tree of Agent, with a page of its own
        const said = spoken();
        const held = desk(said.engine, SHELL, work);
        said.navigation(NAVIGATION);
        const before = [...said.read];

        // When - the first page of Agent is opened, then a page under OS
        held.act((state) => opened(state, 'agent/overview'));
        const agent = held.held().read;
        held.act((state) => opened(state, 'os/library'));

        // Then - each space's tree is its one entry, no page of either was read, and each says it comes after the beta
        expect(held.held().navigation.agent).toStrictEqual([
            {
                entries: [
                    { label: 'Overview', mark: 'grid', nested: false, page: 'agent/overview' },
                ],
            },
        ]);
        expect(held.held().navigation.os.flatMap((group) => group.entries)).toHaveLength(1);
        expect(said.read).toStrictEqual(before);
        expect(agent).toStrictEqual({
            document: {
                blocks: [
                    {
                        detail: 'Coming after the beta.',
                        kind: 'notice',
                        title: 'Agent',
                        tone: 'plain',
                    },
                ],
                says: 'Agent · Coming after the beta.',
            },
            kept: false,
            state: 'read',
        });
        expect(held.held().read).toMatchObject({
            document: { says: 'OS · Coming after the beta.' },
        });
    });

    test('before the engine says its navigation, the spaces Agent and OS already hold their one entry', async () => {
        // Given - a desk whose engine said nothing yet
        const held = desk(spoken().engine, SHELL, work);

        // Then - Machine is empty, Agent and OS are their first page
        expect(held.held().navigation.machine).toStrictEqual([]);
        expect(
            [...held.held().navigation.agent, ...held.held().navigation.os].flatMap((group) =>
                group.entries.map((entry) => entry.page),
            ),
        ).toStrictEqual(['agent/overview', 'os/overview']);
    });
});
