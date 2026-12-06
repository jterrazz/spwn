import type { Action, Navigation, NavigationGroup } from '@spwn/core/extension/display';
import type { ReactElement } from 'react';

import { Button } from '../../../../../../ui/components/package/src/index.ts';
import type { Space } from '../../../application/gateway/engine.ts';
import { AROUND } from '../../../application/navigation/state.ts';
import { making, onPage, unended } from '../../../application/operations/state.ts';
import type { Operation, Operations } from '../../../application/operations/state.ts';
import { Progress } from './progress.tsx';

// value: the pages an operation is placed on beside its target's own: Images for an image, the Overview of the
// value: machines for a machine being made.
export const PLACES = { images: AROUND.images, overview: 'machine/overview' } as const;

// value: the title of the group of the tree that lists the machines, as the engine names it.
const MACHINES = 'Machines';

/** The page of the machine an operation makes. */
export function machinePage(operation: Operation): string {
    return `machine/${operation.target.name}`;
}

/** The machines being made, by the page each one opens: drawn as a skeleton row until the engine lists them. */
export function makingPages(operations: Operations): ReadonlyMap<string, Operation> {
    return new Map(making(operations).map((one) => [machinePage(one), one]));
}

// invariant: a machine being made is listed in the tree at once from its operation, the moment the engine acks it,
// invariant: under the group of the machines, before the engine lists it; once listed, the engine's entry is kept and
// invariant: nothing is added (LONG-ACTIONS section 5.2: "This is not a guess").
export function skeletoned(
    navigation: Navigation<Space>,
    made: ReadonlyMap<string, Operation>,
): Navigation<Space> {
    const listed = new Set(
        navigation.machine.flatMap((group) => group.entries.map((one) => one.page)),
    );
    const added = [...made.entries()]
        .filter(([page]) => !listed.has(page))
        .map(([page, one]) => ({
            label: one.target.name,
            mark: 'machine',
            nested: false,
            page,
        }));
    if (added.length === 0) {
        return navigation;
    }
    const at = navigation.machine.findIndex((group) => group.title === MACHINES);
    const machine: readonly NavigationGroup[] =
        at === -1
            ? [{ entries: added, title: MACHINES }, ...navigation.machine]
            : navigation.machine.map((group, place) =>
                  place === at ? { ...group, entries: [...group.entries, ...added] } : group,
              );
    return { ...navigation, machine: [...machine] };
}

/** The button that asks the engine to cancel an operation, after the owner's plain yes. */
export function cancelling(operation: Operation): Action {
    return {
        arguments: { id: operation.id },
        asks: { kind: 'yes' },
        call: 'operations.cancel',
        kind: 'call',
        label: `Cancel ${operation.label}`,
        weight: 'danger',
    };
}

/** What can be done with an operation drawn in its place: Cancel while it runs and can be, Dismiss once it ended. */
export type Handling = {
    readonly cancel: (operation: Operation) => void;
    readonly forget: (id: string) => void;
    readonly why: (id: string) => string | undefined;
};

/** The buttons of an operation drawn in its place or in the tray: Cancel while it runs and can be, Dismiss once ended. */
export function OperationActs({
    handling,
    operation,
}: {
    readonly handling: Handling;
    readonly operation: Operation;
}): ReactElement | undefined {
    if (unended(operation)) {
        return operation.cancellable && operation.state !== 'cancelling' ? (
            <Button
                label="Cancel"
                press={() => {
                    handling.cancel(operation);
                }}
                small
                weight="plain"
            />
        ) : undefined;
    }
    return (
        <Button
            label="Dismiss"
            press={() => {
                handling.forget(operation.id);
            }}
            small
            weight="plain"
        />
    );
}

/**
 * The operations placed on the open page (LONG-ACTIONS section 5.1, 3): each one drawn where its target is, its
 * progress with its Cancel, or how it ended with its Dismiss; on the Overview of the machines, each machine being made.
 */
export function Placed({
    handling,
    operations,
    page,
}: {
    readonly handling: Handling;
    readonly operations: Operations;
    readonly page: string;
}): ReactElement | undefined {
    const placed = onPage(operations, page, PLACES);
    if (placed.length === 0) {
        return undefined;
    }
    return (
        <section aria-label="In progress here" className="placed">
            {placed.map((one) => (
                <Progress
                    actions={<OperationActs handling={handling} operation={one} />}
                    key={one.id}
                    operation={one}
                    why={handling.why(one.id)}
                />
            ))}
        </section>
    );
}
