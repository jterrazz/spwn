import type { Navigation } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type { Engine, Space } from '../../../../application/gateway/engine.ts';
import { AROUND, opened } from '../../../../application/navigation/state.ts';
import type { Transport } from '../../../outbound/engine/watched.ts';
import { desk } from '../desk.ts';
import type { Desk } from '../desk.ts';
import { answerOf, bones, composedOver, drawn, settled, shell, TREE, work } from './wired.ts';

// value: what the engine's New machine does with the name it is given: acks its operation under the id its claim
// value: took, or refuses it before any line.
type Making =
    | { readonly failure: Failure; readonly kind: 'cancelled' | 'failed' | 'refused' }
    | { readonly id: (name: string) => string; readonly kind: 'acked' };

type Failure = { readonly code: string; readonly when: string };

// value: the tree of an engine that holds one machine, named Dev Linux by the owner, its id dev-linux.
const DEV_LINUX: Navigation<Space> = {
    ...TREE,
    machine: [
        {
            entries: [
                { label: 'Dev Linux', mark: 'machine', nested: false, page: 'machine/dev-linux' },
            ],
            title: 'Machines',
        },
    ],
};

// value: New machine pressed and the name typed in its sheet.
async function pressed(held: Desk, name: string): Promise<void> {
    held.make({
        arguments: { image: 'ubuntu-24.04' },
        asks: { input: 'name', kind: 'name' },
        call: 'machines.create',
        kind: 'call',
        label: 'New machine',
        weight: 'primary',
    });
    held.answer({ kind: 'name', name });
    await settled();
}

const ACKED_AS_TYPED: Making = { id: (name) => name, kind: 'acked' };

// value: the tree handed, with each machine a make claimed listed under the machines by its id when `claims` is set, as
// value: the real fleet lists the record its claim wrote, not made.
function claimedIn(
    tree: Navigation<Space>,
    ids: readonly string[],
    claims: boolean,
): Navigation<Space> {
    if (!claims) {
        return tree;
    }
    const pages = new Set(tree.machine.flatMap((group) => group.entries.map((one) => one.page)));
    const claimed = ids
        .filter((id) => !pages.has(`machine/${id}`))
        .map((id) => ({ label: id, mark: 'machine', nested: false, page: `machine/${id}` }));
    return {
        ...tree,
        machine: tree.machine.map((group) =>
            group.title === 'Machines'
                ? { ...group, entries: [...group.entries, ...claimed] }
                : group,
        ),
    };
}

// value: how a make acked as that operation ends on the engine's side, failed or cancelled, with the failure its call
// value: answers; none for a make that never ends.
function endOf(
    making: Making,
    operation: object,
): undefined | { readonly failure: Failure; readonly operation: object } {
    if (making.kind !== 'failed' && making.kind !== 'cancelled') {
        return undefined;
    }
    const failure = making.kind === 'failed' ? { failure: making.failure.code } : {};
    return {
        failure: making.failure,
        operation: { ...operation, ended: 1, ...failure, state: making.kind },
    };
}

// value: an engine on the wire whose New machine acks its operation and never ends, and keeps it for its list; every
// value: read answers at once, its tree the one handed, with the machines its makes claimed when `claims` is set.
// value: `composed` is the window's own composition over it, as a release composes it.
function holding(
    making: Making = ACKED_AS_TYPED,
    tree: Navigation<Space> = TREE,
    claims = false,
): { readonly composed: () => Engine; readonly listed: () => number } {
    const operations: unknown[] = [];
    const ids: string[] = [];
    const watchers: ((value: unknown) => void)[] = [];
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
        if (call === 'machines.create' && making.kind === 'refused') {
            tell({ failure: making.failure });
        } else if (call === 'machines.create') {
            const id = making.kind === 'acked' ? making.id(String(input.name)) : 'web';
            const operation = {
                by: 'owner',
                call,
                cancellable: true,
                id: '7e',
                label: `Making ${id}`,
                started: 0,
                state: 'running',
                steps: [],
                target: { kind: 'machine', name: id },
            };
            operations.push(operation);
            ids.push(id);
            tell({ operation });
            const end = endOf(making, operation);
            if (end !== undefined) {
                operations.splice(0, operations.length, end.operation);
                for (const watcher of watchers) {
                    watcher({ each: end.operation });
                }
                tell({ failure: end.failure });
            }
        } else if (call === 'operations.watch') {
            watchers.push(tell);
        } else if (call !== 'operations.watch' && call !== 'hypervisor.show') {
            const listing = claimedIn(tree, ids, claims);
            tell({
                answer: call === 'navigation.read' ? listing : answerOf(call, input, operations),
            });
        }
        return () => {
            hung = true;
        };
    };
    return {
        composed: () => composedOver(transport),
        listed: () => lists,
    };
}

// value: an engine on the wire that lists the operations handed and answers every read at once, its tree the one that
// value: holds dev.
function lister(held: readonly unknown[]): Engine {
    const transport: Transport = (call, input, heard) => {
        if (call !== 'operations.watch' && call !== 'hypervisor.show') {
            queueMicrotask(() => {
                heard({
                    kind: 'line',
                    line: JSON.stringify({ answer: answerOf(call, input, [...held]) }),
                });
            });
        }
        return () => undefined;
    };
    return composedOver(transport);
}

// value: a make of dev the engine lists, as it ended.
function madeDev(id: string, state: string): unknown {
    return {
        by: 'owner',
        call: 'machines.create',
        cancellable: false,
        ended: 1,
        id,
        label: 'Making dev',
        started: 0,
        state,
        steps: [],
        target: { kind: 'machine', name: 'dev' },
        ...(state === 'failed' ? { failure: 'machine.no-image' } : {}),
    };
}

describe('operated', () => {
    // invariant: the owner's case (LONG-ACTIONS section 7, test 4), through the real engine adapter: a New machine whose
    // invariant: operation stays open never blocks the window; its machine appears at once as a skeleton row, every
    // invariant: other page draws its answer, the tray counts it, and a reload draws it again from `operations.list`.
    test('a machine being made appears at once, never blocks a page, is counted, and survives a reload', async () => {
        // Given - the window over an engine whose make acks and never ends, its tree listing what its claim wrote
        const engine = holding(ACKED_AS_TYPED, TREE, true);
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
        const moved = await drawn(held);

        // When - the window is reloaded: the desk closed, a new one composed over the same engine
        held.close();
        const again = desk(engine.composed(), shell, work);
        await settled();
        again.act((state) => opened(state, 'machine/overview'));
        await settled();
        const reloaded = await drawn(again);
        again.close();

        // Then - each page drew its answer; listed and reloaded, web's one row says where its make stands
        expect([
            pages,
            bones(moved),
            moved.includes('Making · Running'),
            bones(reloaded),
            ['ui-row-bone', 'Making · Running', 'aria-label="In progress: 1"', 'Making web'].filter(
                (one) => !reloaded.includes(one),
            ),
        ]).toStrictEqual([['read', 'read', 'read'], 1, true, 1, []]);
        expect(engine.listed()).toBeGreaterThanOrEqual(2);
    });

    // invariant: LA-L4 finding 1: a make whose name folds to a machine the owner has is placed on the id the engine's
    // invariant: claim took, and its skeleton row says the name the owner typed (plan amendment 157).
    test('a make of dev_linux beside Dev Linux opens dev-linux-2 and draws one skeleton row, named as typed', async () => {
        // Given - the window over an engine that holds Dev Linux and claims dev-linux-2 for dev_linux
        const engine = holding({ id: () => 'dev-linux-2', kind: 'acked' }, DEV_LINUX);
        const held = desk(engine.composed(), shell, work);
        await settled();

        // When - New machine dev_linux is made
        await pressed(held, 'dev_linux');
        const { page } = held.held().state;
        const text = await drawn(held);
        held.close();

        // Then - the new machine's page is open, one skeleton row says dev_linux, and Dev Linux keeps its own row
        expect([page, bones(text), text.includes('title="dev_linux"')]).toStrictEqual([
            'machine/dev-linux-2',
            1,
            true,
        ]);
    });

    // invariant: LA-L4 read finding 1: the target of a make is the id its claim took, so an entry the engine lists
    // invariant: under that page is the machine being made: its one row says where the make stands, never a second row.
    test('a make the engine lists by its claimed id keeps its row drawn as being made, once', async () => {
        // Given - an engine that acks a make under dev-linux, and whose tree already lists dev-linux
        const engine = holding({ id: () => 'dev-linux', kind: 'acked' }, DEV_LINUX);
        const held = desk(engine.composed(), shell, work);
        await settled();

        // When - New machine Dev Linux is made
        await pressed(held, 'Dev Linux');
        const text = await drawn(held);
        held.close();

        // Then - the one row of dev-linux is drawn as being made
        expect([
            bones(text),
            text.includes('Making · Running'),
            text.split('title="Dev Linux"').length - 1,
        ]).toStrictEqual([1, true, 1]);
    });

    test('a retyped taken name is asked again in its sheet, and draws nothing on the machine that holds it', async () => {
        // Given - an engine that refuses Dev Linux as taken before any line
        const failure = { code: 'machine.taken', when: 'a machine named Dev Linux exists' };
        const engine = holding({ failure, kind: 'refused' }, DEV_LINUX);
        const held = desk(engine.composed(), shell, work);
        await settled();

        // When - New machine Dev Linux is made
        await pressed(held, 'Dev Linux');
        const now = held.held();
        const text = await drawn(held);
        held.close();

        // Then - the sheet asks again, no operation is held, and no row says Not made
        expect([
            now.asking?.call,
            now.operations.all,
            bones(text),
            text.includes('Not made'),
        ]).toStrictEqual(['machines.create', [], 0, false]);
    });

    // invariant: LONG-ACTIONS section 5.2: a make that failed reads "Not made: <why>" in the engine's words, until the
    // invariant: owner dismisses it.
    test('a make that failed reads Not made with the engine words, until it is dismissed', async () => {
        // Given - an engine whose make of web fails once acked
        const failure = {
            code: 'machine.no-image',
            when: 'the image ubuntu-24.04 could not be fetched',
        };
        const engine = holding({ failure, kind: 'failed' }, TREE);
        const held = desk(engine.composed(), shell, work);
        await settled();

        // When - New machine web is made, then its failure is dismissed
        await pressed(held, 'web');
        const failed = await drawn(held);
        held.forget('7e');
        await settled();
        const dismissed = await drawn(held);
        held.close();

        // Then - the row said why it was not made, and is gone once dismissed
        expect([
            /Not made: [^<]*/v.exec(failed)?.[0],
            bones(failed),
            bones(dismissed),
        ]).toStrictEqual(['Not made: the image ubuntu-24.04 could not be fetched', 1, 0]);
    });

    // invariant: LA-L8 F5, the window's part: a make the owner cancelled ends in the window's own sentence, read from its
    // invariant: operation's state, never in the engine's words of the refusal its call answered.
    test('a make the owner cancelled says Cancelled, never the refusal its call answered', async () => {
        // Given - an engine whose make of web, once acked, ends cancelled and answers its call engine.cancelled
        const failure = {
            code: 'engine.cancelled',
            when: 'it was cancelled while it ran, and what it had begun was taken back',
        };
        const engine = holding({ failure, kind: 'cancelled' }, TREE);
        const held = desk(engine.composed(), shell, work);
        await settled();

        // When - New machine web is made
        await pressed(held, 'web');
        const now = held.held();
        held.close();

        // Then - the window says Cancelled as done, and keeps no failure's words for the make
        expect([now.told, now.operations.why.has('7e')]).toStrictEqual([
            { says: 'Cancelled', state: 'done' },
            false,
        ]);
    });

    // invariant: LA-L4B read finding 1: a claimed id is given back once its record is gone, so the engine may list an
    // invariant: old make of dev that failed beside a later one, done: the machine it made is drawn made, never Not made.
    test('a machine made again after a make of it failed is drawn made, with no skeleton row', async () => {
        // Given - an engine that lists a failed make of dev, then a later make of dev, done, and whose tree lists dev
        const engine = lister([madeDev('old', 'failed'), madeDev('new', 'done')]);

        // When - the window opens over it
        const held = desk(engine, shell, work);
        await settled();
        const text = await drawn(held);
        held.close();

        // Then - dev's row neither says Not made nor is a skeleton
        expect([text.includes('Not made'), bones(text)]).toStrictEqual([false, 0]);
    });
});
