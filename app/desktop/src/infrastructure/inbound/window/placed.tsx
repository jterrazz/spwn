import type { Action, Navigation, NavigationGroup } from '@spwn/core/extension/display';
import type { ReactElement } from 'react';

import type { Space } from '../../../application/gateway/engine.ts';
import { AROUND } from '../../../application/navigation/state.ts';
import { making, onPage } from '../../../application/operations/state.ts';
import type { Operation, Operations } from '../../../application/operations/state.ts';
import { OperationActs } from './form.tsx';
import type { Handling } from './form.tsx';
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

/**
 * The machines being made that the engine does not list yet, by page: the only ones the tree adds an entry for, so a
 * machine the engine lists is never drawn twice; its own entry draws the make (the target is the id its claim took).
 */
export function unlisted(
    navigation: Navigation<Space>,
    made: ReadonlyMap<string, Operation>,
): ReadonlyMap<string, Operation> {
    const listed = new Set(
        navigation.machine.flatMap((group) => group.entries.map((one) => one.page)),
    );
    return new Map([...made.entries()].filter(([page]) => !listed.has(page)));
}

// invariant: a machine being made is listed in the tree at once from its operation, the moment the engine acks it,
// invariant: under the group of the machines, before the engine lists it, by the name the owner typed when this window
// invariant: made it, else its id; once listed, the engine's entry is kept and nothing is added (LONG-ACTIONS section
// invariant: 5.2: "This is not a guess"; plan amendment 157: the window shows the name).
export function skeletoned(
    navigation: Navigation<Space>,
    made: ReadonlyMap<string, Operation>,
    named: ReadonlyMap<string, string> = new Map(),
): Navigation<Space> {
    const added = [...unlisted(navigation, made).entries()].map(([page, one]) => ({
        label: named.get(one.id) ?? one.target.name,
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
