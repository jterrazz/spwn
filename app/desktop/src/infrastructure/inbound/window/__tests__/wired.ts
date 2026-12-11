import { component } from '@jterrazz/test';
import type { Navigation } from '@spwn/core/extension/display';
import { createElement } from 'react';

import type { Engine, Space } from '../../../../application/gateway/engine.ts';
import type { Shell } from '../../../../application/gateway/shell.ts';
import { working } from '../../../../application/gateway/work.ts';
import { chosen, launched } from '../../../../composition/launch.ts';
import type { Transport } from '../../../outbound/engine/watched.ts';
import type { Desk } from '../desk.ts';
import { Desktop } from '../desktop.tsx';

export const work = working((error) => {
    throw error;
});

export const shell: Shell = {
    app: 'Spwn',
    allow: () => undefined,
    drawn: () => undefined,
    keep: () => undefined,
    kept: () => undefined,
    system: 'macos',
};

// value: the turns of microtasks a proof lets pass for the engine's answers to be heard and held.
export async function settled(): Promise<void> {
    for (let turn = 0; turn < 50; turn += 1) {
        await Promise.resolve();
    }
}

export async function drawn(held: Desk): Promise<string> {
    const result = await component.render(
        createElement(Desktop, { held, question: () => undefined, shell }),
    );
    return result.html.text;
}

// value: how many skeleton rows a drawing holds.
export function bones(text: string): number {
    return text.split('class="ui-row-bone"').length - 1;
}

// value: the tree of an engine that holds one machine, dev.
export const TREE: Navigation<Space> = {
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
export function answerOf(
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

// value: the window's own composition, as a release composes it, over an engine on the wire.
export function composedOver(transport: Transport): Engine {
    return chosen(launched('release', []), undefined, { shell, transport, work });
}
