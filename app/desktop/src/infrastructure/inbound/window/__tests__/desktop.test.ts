import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import type { Engine, EngineLine, Navigation } from '../../../../application/gateway/engine.ts';
import type { Shell } from '../../../../application/gateway/shell.ts';
import { opened, restored, START, switched } from '../../../../application/navigation/state.ts';
import { desk } from '../desk.ts';
import { Desktop } from '../desktop.tsx';
import { keyed } from '../moves.ts';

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

type Spoken = {
    readonly engine: Engine;
    readonly following: () => number;
    readonly line: (line: EngineLine) => void;
    readonly navigation: (navigation: Navigation) => void;
};

function spoken(): Spoken {
    const lines = new Set<(line: EngineLine) => void>();
    const navigations = new Set<(navigation: Navigation) => void>();
    return {
        engine: {
            follow: (heard) => {
                lines.add(heard);
                return () => {
                    lines.delete(heard);
                };
            },
            navigate: (heard) => {
                navigations.add(heard);
                return () => {
                    navigations.delete(heard);
                };
            },
        },
        following: () => lines.size + navigations.size,
        line: (line) => {
            for (const heard of lines) {
                heard(line);
            }
        },
        navigation: (navigation) => {
            for (const heard of navigations) {
                heard(navigation);
            }
        },
    };
}

function shelled(): { readonly kept: string[]; readonly shell: Shell } {
    const kept: string[] = [];
    return {
        kept,
        shell: {
            drawn: () => undefined,
            keep: (next) => {
                kept.push(next);
            },
            kept: () => kept.at(-1),
            system: 'macos',
        },
    };
}

describe('desktop', () => {
    test('starts where the shell kept it, and hands the shell what to keep at each move', () => {
        // Given - a desk over a shell that kept nothing
        const { kept, shell } = shelled();
        const held = desk(spoken().engine, shell);

        // When - Agent is switched to, then a move goes nowhere
        held.act((state) => switched(state, 'agent'));
        held.act((state) => state);

        // Then - the desk is on Agent, the shell kept one text, and that text restores the same place
        expect(held.held().state.space).toBe('agent');
        expect(kept).toHaveLength(1);
        expect(restored(kept[0]).page).toBe('agent/overview');
    });

    test('tells who watches at each line and each move, and nobody for a move that goes nowhere', () => {
        // Given - a watched desk
        const said = spoken();
        const held = desk(said.engine, shelled().shell);
        let told = 0;
        held.watch(() => {
            told += 1;
        });

        // When - the engine says a line and its navigation, a page is opened, then nothing moves
        said.line({ state: 'stopped' });
        said.navigation(NAVIGATION);
        held.act((state) => opened(state, 'agent/overview'));
        held.act((state) => state);

        // Then - it was told three times, and holds the line and the navigation it heard
        expect(told).toBe(3);
        expect(held.held().line).toStrictEqual({ state: 'stopped' });
        expect(held.held().navigation).toBe(NAVIGATION);
    });

    test('stops following the engine when it is closed', () => {
        // Given - a desk that follows the line and the navigation of its engine
        const said = spoken();
        const held = desk(said.engine, shelled().shell);
        const before = said.following();

        // When - it is closed
        held.close();

        // Then - the engine is followed by nobody
        expect(before).toBe(2);
        expect(said.following()).toBe(0);
    });

    test('draws the bar, its switch, its tree and its foot, the top bar and the page, from its desk', () => {
        // Given - a desk on Agent, the engine stopped
        const said = spoken();
        const { shell } = shelled();
        const held = desk(said.engine, shell);
        said.navigation(NAVIGATION);
        said.line({ state: 'stopped' });
        held.act((state) => switched(state, 'agent'));

        // When - the desktop is drawn
        const drawn = renderToStaticMarkup(createElement(Desktop, { held, shell }));

        // Then - the frame is on Agent, the head drags the window, and each part is drawn once
        expect(drawn).toContain('<div class="win" data-space="agent">');
        expect(drawn).toContain('<div class="nav-top" data-tauri-drag-region="true"></div>');
        expect(drawn).toContain('<div class="crumb"><span>Agent</span>');
        expect(drawn).toContain('data-engine="stopped"');
        expect(drawn.match(/class="(?:sw|nl|nf|rz|bar|page)"/gu)).toHaveLength(6);
    });

    test('a key moves the desktop only with Command held', () => {
        // Given - Agent, reached from the first page by ⌘2
        const agent = keyed(START, { command: true, control: false, key: '2' });

        // Then - ⌘[ goes back, ⌃⌘S collapses the bar, and a bare key or an unknown one moves nothing
        expect(agent.space).toBe('agent');
        expect(keyed(agent, { command: true, control: false, key: '[' }).space).toBe('machine');
        expect(keyed(START, { command: true, control: true, key: 'S' }).collapsed).toBe(true);
        expect(keyed(START, { command: false, control: false, key: '2' })).toBe(START);
        expect(keyed(START, { command: true, control: false, key: 'x' })).toBe(START);
    });
});
