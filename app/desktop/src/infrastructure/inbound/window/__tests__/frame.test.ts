import { describe, expect, test } from 'vitest';

import type { Navigation } from '../../../../application/gateway/engine.ts';
import { AROUND, opened, START, switched } from '../../../../application/navigation/state.ts';
import { bar, foot, frame, page, tree } from '../frame.ts';

const NAVIGATION: Navigation = {
    agent: [
        {
            entries: [{ label: 'Overview', mark: 'grid', nested: false, page: 'agent/overview' }],
            title: undefined,
        },
    ],
    machine: [
        {
            entries: [{ label: 'Overview', mark: 'grid', nested: false, page: 'machine/overview' }],
            title: undefined,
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

describe('frame', () => {
    test('draws the three spaces as three tabs in their order, each with its key', () => {
        // Given - the frame as it is drawn once
        const drawn = frame();

        // Then - Machine, Agent and OS are three tabs, pressed by ⌘1, ⌘2 and ⌘3, and the head is what drags the window
        expect(
            [...drawn.matchAll(/data-switch="(?<space>\w+)" title="(?<title>[^"]+)"/gu)].map(
                (tab) => [tab.groups?.space, tab.groups?.title],
            ),
        ).toStrictEqual([
            ['machine', 'Machine (⌘1)'],
            ['agent', 'Agent (⌘2)'],
            ['os', 'OS (⌘3)'],
        ]);
        expect(drawn).toContain('<div class="nav-top" data-tauri-drag-region></div>');
    });

    test('draws the tree of the space shown, the open page marked, a machine nested under its Mac', () => {
        // Given - Machine, on the page of a machine
        const state = opened(START, 'machine/vm:studio/dev');

        // When - its tree is drawn
        const drawn = tree(NAVIGATION, state);

        // Then - groups carry their titles, the machine is a nested dot of its colour, marked as the open page, its name escaped
        expect(drawn).toContain('<div class="cap"><span>Machines</span></div>');
        expect(drawn).toContain(
            '<button class="ni ind" data-page="machine/vm:studio/dev" aria-current="page" title="linux&lt;dev&gt;"><span class="idot" data-colour="blue"></span><span class="lb">linux&lt;dev&gt;</span></button>',
        );
        expect(drawn.match(/aria-current/gu)).toHaveLength(1);
        expect(drawn).not.toContain('agent/overview');
    });

    test('says a group lists nothing yet, and never invents an entry', () => {
        // Given - Machine, whose group of extensions lists nothing
        const drawn = tree(NAVIGATION, START);

        // Then - the group keeps its title and says none is listed
        expect(drawn).toContain(
            '<div><div class="cap"><span>Extensions</span></div><div class="nil">None listed yet</div></div>',
        );
    });

    test('says where the open page is, and offers back only when a page is behind', () => {
        // Given - the first page, then Agent opened from it
        const first = bar(NAVIGATION, START);
        const second = bar(NAVIGATION, switched(START, 'agent'));

        // Then - the path is the space then the page; back is off at first and on after a move
        expect(first).toContain('<div class="crumb"><span>Machine</span>');
        expect(first).toContain(
            'data-do="back" aria-label="Back (⌘[)" title="Back (⌘[)" disabled>',
        );
        expect(second).toContain('<div class="crumb"><span>Agent</span>');
        expect(second).toContain('data-do="back" aria-label="Back (⌘[)" title="Back (⌘[)">');
        expect(second).toContain('title="Find is not built yet" aria-disabled="true"');
    });

    test('says the engine in a few words at the foot, its whole sentence on hover, beside Devices and Settings', () => {
        // Given - an engine that runs a build named by a whole commit, and Devices open
        const version = 'dry-run-2a8e350625dc6d1e1a313e2a4460171e8ad1bcde';
        const drawn = foot({ state: 'running', version }, opened(START, AROUND.devices));

        // Then - the foot says it runs, keeps the sentence as its title with the commit cut to seven, and marks Devices
        expect(drawn).toContain(
            '<span class="eng" data-engine="running" title="Engine running · dry-run-2a8e350"><span class="idot"></span><span class="lb">Engine running</span></span>',
        );
        expect(drawn).toContain('data-page="around/devices" aria-current="page" title="Devices"');
        expect(drawn).toContain('data-page="around/settings" title="Settings"');
    });

    test('a page says it is not built yet, under its own name, and shows no sample', () => {
        // Given - the first page of Agent, the engine running
        const drawn = page(NAVIGATION, switched(START, 'agent'), {
            state: 'running',
            version: 'dev',
        });

        // Then - its head and its plain state name it, and nothing of the engine is said
        expect(drawn).toContain('<h3>Overview</h3><p>Agent · not built yet</p>');
        expect(drawn).toContain('<b>Overview is not built yet</b>');
        expect(drawn).not.toContain('class="nb"');
    });

    test('a page says the whole sentence of an engine that does not run', () => {
        // Given - the first page, and no engine answering
        const drawn = page(NAVIGATION, START, { at: '/Users/you/engine.sock', state: 'absent' });

        // Then - the sentence of the engine stands above the plain state
        expect(drawn).toContain(
            '<div class="nb" data-engine="absent"><span class="idot"></span><div><b>No engine</b><span>No engine answers at /Users/you/engine.sock. Open Spwn to start it.</span></div></div>',
        );
    });

    test('a page nothing opens any more says so', () => {
        // Given - a kept page of a machine the engine lists no more
        const drawn = page(NAVIGATION, opened(START, 'machine/vm:studio/gone'), {
            state: 'running',
            version: 'dev',
        });

        // Then - it says nothing opens it, and names no machine
        expect(drawn).toContain('<b>Nothing opens this page any more</b>');
        expect(drawn).not.toContain('gone');
    });
});
