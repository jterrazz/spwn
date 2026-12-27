import { button } from '@jterrazz/test';

import { line } from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { app } from '../../../../../outbound/engine/fleet/__tests__/drift.ts';
import type { opened } from './opened.tsx';

export const MARK = '0123456789abcdef';
export const NEWER = 'fedcba9876543210';
export const RAN = {
    actor: 'you',
    at: '2026-12-13T09:00:00Z',
    call: 'plugins.update',
    outcome: 'done',
    part: '@spwn/node',
    target: 'domekitchen-linux',
    took: 120_000,
};
export const TITLED = [{ name: '@spwn/node', summary: 'JavaScript.', title: 'Node.js' }];

export const old = (name: string, have: string, latest: string, manager?: string) =>
    app(name, 'outdated', { have, latest, ...(manager === undefined ? {} : { manager }) });
export const NODE = old('node', '22.1', '24.0', 'brew');
export const GIT = old('git', '2.43', '2.51', 'apt');

export const planned = (steps: readonly string[], seen = MARK) =>
    line({ answer: { ...(seen === '' ? {} : { seen }), steps, writes: [] } });
export const MOVES = 'node: update the formula node (24.0) for node';
export const changed = line({
    failure: { code: 'confirmation.changed', seen: NEWER, when: 'It changed since' },
});

type Opened = Awaited<ReturnType<typeof opened>>;
type Look = NonNullable<Parameters<typeof opened>[1]>;
type Visitor = Parameters<Look>[0];
type Engine = Opened['engine'];

export const asks = ({ of }: Engine) =>
    of('plugins.update').map(({ input, word }) => [input, word]);
export const words = (): string => document.body.textContent ?? '';
export const buttons = (label: string): readonly HTMLButtonElement[] =>
    [...document.querySelectorAll('main button')]
        .filter((one) => one instanceof HTMLButtonElement)
        .filter(({ textContent }) => textContent === label);

// value: the nth time the engine was asked about an update, answered.
export async function answer(
    engine: Engine,
    at: number,
    told: ReturnType<typeof line>,
): Promise<void> {
    await engine.came('plugins.update', at);
    engine.of('plugins.update')[at]?.tell(told);
}

export const press = async (visitor: Visitor, label: string): Promise<void> => {
    await visitor.click(button(label, { exact: true }));
};

// value: what an update that moved these apps answers (packages/core/machine/plugin/contract/documents.ts, `Changed`).
export const moved = (plugins: readonly string[], notices: readonly string[] = []) =>
    line({
        answer: {
            machine: 'domekitchen-linux',
            ...(notices.length === 0 ? {} : { notices }),
            steps: plugins.map((plugin) => ({ does: `update ${plugin}`, plugin, writes: [] })),
        },
    });

// value: an update as the feed of the operations tells it.
export const running = (
    name: string,
    steps: readonly (readonly [string, string])[],
    ended?: number,
    part?: string,
) => ({
    by: 'owner',
    call: 'plugins.update',
    cancellable: false,
    id: 'u1',
    label: `Updating plugins on ${name}`,
    started: 7,
    state: ended === undefined ? 'running' : 'done',
    steps: steps.map(([plugin, state]) => ({ name: `update ${plugin}`, state })),
    target: { kind: name === '' ? 'host' : 'machine', name },
    ...(ended === undefined ? {} : { ended }),
    ...(part === undefined ? {} : { part }),
});
