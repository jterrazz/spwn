import { component } from '@jterrazz/test';
import type { Navigation } from '@spwn/core/extension/display';
import { createElement } from 'react';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Space } from '../../../../application/gateway/engine.ts';
import { AROUND, opened, START } from '../../../../application/navigation/state.ts';
import type { Navigated } from '../../../../application/navigation/state.ts';
import { Named } from '../engine-line.ts';
import { Foot, Switch, Tree } from '../frame.tsx';

// value: the window of the release's app, which every part of the window is drawn in.
const inWindow = component.wrap((ui) => createElement(Named.Provider, { value: 'Spwn' }, ui));

const NAVIGATION: Navigation<Space> = {
    agent: [
        {
            entries: [{ label: 'Agents', mark: 'agent', nested: false, page: 'agent/agents' }],
        },
    ],
    machine: [
        {
            entries: [{ label: 'Overview', mark: 'grid', nested: false, page: 'machine/overview' }],
        },
        {
            entries: [
                { label: 'This Mac', mark: 'mac', nested: false, page: 'machine/mac:studio' },
                { label: 'linux<dev>', mark: 'blue', nested: true, page: 'machine/vm:studio/dev' },
            ],
            title: 'Machines',
        },
        { entries: [], title: 'Extensions' },
    ],
    os: [],
};

function unread(why: string | undefined): Navigation<Space> {
    return {
        ...NAVIGATION,
        machine: [{ entries: [], title: 'Machines', unread: why === undefined ? {} : { why } }],
    };
}

const still = (): void => undefined;

async function tree(navigation: Navigation<Space>, state: Navigated): Promise<string> {
    return await rendered(createElement(Tree, { act: still, navigation, state }));
}

async function rendered(drawn: ReactElement): Promise<string> {
    const result = await inWindow.render(drawn);
    return result.html.text;
}

describe('frame', () => {
    test('draws the three spaces as three tabs in their order, each with its key, the space shown pressed', async () => {
        // Given - the switch, Agent shown
        const drawn = await rendered(createElement(Switch, { act: still, space: 'agent' }));

        // Then - Machine, Agent and OS are three tabs, pressed by ⌘1, ⌘2 and ⌘3, and Agent alone is pressed
        expect(
            [
                ...drawn.matchAll(
                    /aria-label="(?<name>\w+)" aria-pressed="(?<pressed>\w+)" title="(?<title>[^"]+)"/gu,
                ),
            ].map((tab) => [tab.groups?.name, tab.groups?.pressed, tab.groups?.title]),
        ).toStrictEqual([
            ['Machine', 'false', 'Machine (⌘1)'],
            ['Agent', 'true', 'Agent (⌘2)'],
            ['OS', 'false', 'OS (⌘3)'],
        ]);
    });

    test('draws the tree of the space shown, the open page marked, a machine nested under its Mac', async () => {
        // Given - Machine, on the page of a machine
        const drawn = await tree(NAVIGATION, opened(START, 'machine/vm:studio/dev'));

        // Then - groups carry their titles, the machine is a nested dot of its colour, marked as the open page, its name escaped
        expect(drawn).toContain('<div class="cap"><span>Machines</span></div>');
        expect(drawn).toContain(
            '<button aria-current="page" class="ni ind" title="linux&lt;dev&gt;" type="button"><span class="idot" data-colour="blue"></span><span class="lb">linux&lt;dev&gt;</span></button>',
        );
        expect(drawn.match(/aria-current/gu)).toHaveLength(1);
        expect(drawn).not.toContain('Agents');
    });

    test('says a group read and empty lists nothing yet, and never invents an entry', async () => {
        // Given - Machine, whose group of extensions was read and lists nothing
        const drawn = await tree(NAVIGATION, START);

        // Then - the group keeps its title and says none is listed
        expect(drawn).toContain(
            '<div><div class="cap"><span>Extensions</span></div><div class="nil" title="None listed yet">None listed yet</div></div>',
        );
    });

    test('says a group the engine has not read is not read, in the words of its refusal when it gave one', async () => {
        // Given - Machine, its machines not read yet, then refused by the engine
        const waiting = await tree(unread(undefined), START);
        const refused = await tree(unread('the list timed out'), START);

        // Then - neither says that none is listed: one waits for the engine, the other says the refusal
        expect(waiting).toContain('>Not read from the engine yet</div>');
        expect(refused).toContain('>Not read: the list timed out</div>');
        expect(waiting + refused).not.toContain('None listed yet');
    });

    test('says the engine in a few words at the foot, its whole sentence on hover, beside Devices and Settings', async () => {
        // Given - an engine that runs a build named by a whole commit, and Devices open
        const version = 'dry-run-2a8e350625dc6d1e1a313e2a4460171e8ad1bcde';
        const drawn = await rendered(
            createElement(Foot, {
                act: still,
                line: { state: 'running', version },
                state: opened(START, AROUND.devices),
                waits: 1,
            }),
        );

        // Then - the foot says it runs, keeps the sentence as its title with the commit cut to seven, and marks Devices
        expect(drawn).toContain(
            '<span class="eng" data-engine="running" title="Engine running · dry-run-2a8e350"><span class="idot"></span><span class="lb">Engine running</span></span>',
        );
        expect(drawn).toContain('<button aria-current="page" aria-label="Devices"');
        expect(drawn).toContain('<button aria-label="Settings"');
        expect(drawn.match(/class="pip"/gu)).toHaveLength(1);
    });
});
