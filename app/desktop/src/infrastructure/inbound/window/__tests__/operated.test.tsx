import { component } from '@jterrazz/test';
import type { Navigation } from '@spwn/core/extension/display';
import { createElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Engine, Space } from '../../../../application/gateway/engine.ts';
import type { Shell } from '../../../../application/gateway/shell.ts';
import { working } from '../../../../application/gateway/work.ts';
import { AROUND, opened } from '../../../../application/navigation/state.ts';
import { chosen, launched } from '../../../../composition/launch.ts';
import type { Transport } from '../../../outbound/engine/watched.ts';
import { desk } from '../desk.ts';
import type { Desk } from '../desk.ts';
import { Desktop } from '../desktop.tsx';

const work = working((error) => {
    throw error;
});

const shell: Shell = {
    allow: () => undefined,
    drawn: () => undefined,
    keep: () => undefined,
    kept: () => undefined,
    system: 'macos',
};

// value: the turns of microtasks a proof lets pass for the engine's answers to be heard and held.
async function settled(): Promise<void> {
    for (let turn = 0; turn < 50; turn += 1) {
        await Promise.resolve();
    }
}

async function drawn(held: Desk): Promise<string> {
    const result = await component.render(
        createElement(Desktop, { held, question: () => undefined, shell }),
    );
    return result.html.text;
}

// value: the tree of an engine that holds one machine, dev.
const TREE: Navigation<Space> = {
    agent: [],
    machine: [
        {
            entries: [{ label: 'dev', mark: 'machine', nested: false, page: 'machine/dev' }],
            title: 'Machines',
        },
        {
            entries: [{ label: 'Overview', mark: 'grid', nested: false, page: 'machine/overview' }],
            title: 'Extensions',
        },
    ],
    os: [],
};

// value: what the engine answers each read at once: its status, its verdict, its tree, its images, its operations,
// value: and any page, read.
function answerOf(
    call: string,
    input: Readonly<Record<string, unknown>>,
    held: unknown[],
): unknown {
    const answers: Readonly<Record<string, unknown>> = {
        'engine.judge': { compatible: true },
        'engine.status': { pid: 1 },
        'images.list': { images: [{ name: 'ubuntu-24.04', state: 'here', system: 'linux' }] },
        'navigation.read': TREE,
        'operations.list': { operations: held },
        'pages.list': { pages: [] },
    };
    return (
        answers[call] ?? {
            document: { blocks: [], says: `Read ${String(input.page)}` },
            state: 'read',
        }
    );
}

// value: an engine on the wire whose New machine acks its operation and never ends, and keeps it for its list; every
// value: read answers at once. `composed` is the window's own composition over it, as a release composes it.
function holding(): { readonly composed: () => Engine; readonly listed: () => number } {
    const operations: unknown[] = [];
    let lists = 0;
    const transport: Transport = (call, input, heard) => {
        let hung = false;
        const tell = (value: unknown): void => {
            queueMicrotask(() => {
                if (!hung) {
                    heard({ kind: 'line', line: JSON.stringify(value) });
                }
            });
        };
        lists += call === 'operations.list' ? 1 : 0;
        if (call === 'machines.create') {
            const operation = {
                by: 'owner',
                call,
                cancellable: true,
                id: '7e',
                label: 'Making web',
                started: 0,
                state: 'running',
                steps: [],
                target: {
                    kind: 'machine',
                    name: String(input.name),
                },
            };
            operations.push(operation);
            tell({ operation });
        } else if (call !== 'operations.watch' && call !== 'hypervisor.show') {
            tell({ answer: answerOf(call, input, operations) });
        }
        return () => {
            hung = true;
        };
    };
    return {
        composed: () => chosen(launched('release', []), undefined, { shell, transport, work }),
        listed: () => lists,
    };
}

describe('operated', () => {
    // invariant: the owner's case (LONG-ACTIONS section 7, test 4), through the real engine adapter: a New machine whose
    // invariant: operation stays open never blocks the window; its machine appears at once as a skeleton row, every
    // invariant: other page draws its answer, the tray counts it, and a reload draws it again from `operations.list`.
    test('a machine being made appears at once, never blocks a page, is counted, and survives a reload', async () => {
        // Given - the window composed over an engine whose New machine acks its operation and never ends
        const engine = holding();
        const held = desk(engine.composed(), shell, work);
        await settled();

        // When - New machine web is pressed and its name given
        held.make({
            arguments: { image: 'ubuntu-24.04' },
            asks: { input: 'name', kind: 'name' },
            call: 'machines.create',
            kind: 'call',
            label: 'New machine',
            weight: 'primary',
        });
        held.answer({ kind: 'name', name: 'web' });
        await settled();
        const made = held.held();
        const first = await drawn(held);

        // Then - its page opens, nothing is pending, the row of web is a skeleton, the tray counts 1
        expect([made.state.page, made.pending, made.asking]).toStrictEqual([
            'machine/web',
            [],
            undefined,
        ]);
        expect(
            ['ui-row-bone', 'Making · Running', 'aria-label="In progress: 1"'].filter(
                (one) => !first.includes(one),
            ),
        ).toStrictEqual([]);

        // When - Images, Settings, then another machine are opened while the make runs
        const pages: string[] = [];
        for (const page of [AROUND.images, AROUND.settings, 'machine/dev']) {
            held.act((state) => opened(state, page));
            await settled();
            pages.push(held.held().read.state);
        }

        // When - the window is reloaded: the desk closed, a new one composed over the same engine
        held.close();
        const again = desk(engine.composed(), shell, work);
        await settled();
        again.act((state) => opened(state, 'machine/overview'));
        await settled();
        const reloaded = await drawn(again);
        again.close();

        // Then - each page drew its answer, and after the reload the operation and its row are drawn again, listed
        expect(pages).toStrictEqual(['read', 'read', 'read']);
        expect(
            ['ui-row-bone', 'aria-label="In progress: 1"', 'Making web'].filter(
                (one) => !reloaded.includes(one),
            ),
        ).toStrictEqual([]);
        expect(engine.listed()).toBeGreaterThanOrEqual(2);
    });
});
