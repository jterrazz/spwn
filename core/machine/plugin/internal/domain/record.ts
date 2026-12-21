import type { Install } from '../../contract/documents.ts';
import { planChanged, stepFailed } from '../../contract/modes.ts';

export type Inventory = {
    readonly installed: (name: string) => boolean;
    readonly known: (name: string) => boolean;
    readonly present: (name: string) => boolean;
};

export type Record = Pick<Install, 'added' | 'begun' | 'names' | 'pending' | 'plugin'>;

type Plan = {
    readonly kind: 'plan';
    readonly required: readonly string[];
    readonly previous?: readonly string[] | undefined;
};

type Finish = {
    readonly kind: 'finish';
    readonly required: readonly string[];
    readonly started: readonly string[];
    readonly succeeded: readonly string[];
    readonly interrupted: boolean;
};

type Remove = {
    readonly kind: 'remove';
    readonly released?: readonly string[];
    readonly others?: readonly Record[];
};

type Event = Finish | Plan | Remove | { readonly kind: 'check'; readonly names: readonly string[] };

type Decision = {
    readonly record: Record;
    readonly missing: readonly string[];
    readonly removable: readonly string[];
};

type Origin = 'added' | 'pending' | 'protected' | 'suspended' | undefined;

function planned(
    name: string,
    ours: boolean,
    inventory: Inventory | undefined,
    event: Plan,
): Origin {
    if (inventory === undefined) {
        throw stepFailed.of('cannot read package inventory');
    }
    if (!inventory.known(name)) {
        return event.required.includes(name) ? 'pending' : undefined;
    }
    const residual = event.previous?.includes(name) === true && !inventory.present(name);
    return ours || residual ? 'added' : 'protected';
}

function finished(name: string, inventory: Inventory | undefined, event: Finish): Origin {
    if (!event.started.includes(name) || inventory?.known(name) === false) {
        return undefined;
    }
    if (event.succeeded.includes(name) || inventory?.installed(name) === false) {
        return 'added';
    }
    if (event.interrupted) {
        return 'suspended';
    }
    return inventory === undefined ? 'pending' : 'protected';
}

// invariant: a pending name on the shelf might never have started. Only this
// attempt can identify its own starts. A later sighting cannot prove origin.
function origin(
    at: Record,
    name: string,
    inventory: Inventory | undefined,
    event: Finish | Plan | Remove,
): Origin {
    const ours = at.added.includes(name);
    const pending = at.pending?.includes(name) === true;
    if (event.kind !== 'finish' && pending && inventory?.known(name) !== false) {
        throw stepFailed.of(`${at.plugin}: unresolved ownership of ${name}`);
    }
    if (pending && event.kind === 'finish') {
        return finished(name, inventory, event);
    }
    if (!ours && !pending && at.names.includes(name)) {
        return 'protected';
    }
    return event.kind === 'plan'
        ? planned(name, ours, inventory, event)
        : retained(name, ours, inventory, event);
}

function retained(
    name: string,
    ours: boolean,
    inventory: Inventory | undefined,
    event: Finish | Remove,
): Origin {
    const released = event.kind === 'remove' && event.released?.includes(name) === true;
    return ours && !released && inventory?.known(name) !== false ? 'added' : undefined;
}

function checked(at: Record, inventory: Inventory | undefined, names: readonly string[]): Decision {
    if (
        names.some(
            (name) => at.pending?.includes(name) === true && inventory?.known(name) !== false,
        )
    ) {
        throw planChanged.of(at.plugin);
    }
    return { record: at, missing: [], removable: [] };
}

function incomplete(
    at: Record,
    inventory: Inventory | undefined,
    event: Finish | Plan | Remove,
    missing: readonly string[],
): boolean {
    return event.kind === 'remove'
        ? at.begun === true || !at.added.every((name) => inventory?.installed(name) === true)
        : event.kind === 'plan' || missing.length > 0;
}

// invariant: the manager must confirm absence after the last write and version
// check. A reservation alone can never become an addition or authorize removal.
export function transition(at: Record, inventory: Inventory | undefined, event: Event): Decision {
    if (event.kind === 'check') {
        return checked(at, inventory, event.names);
    }
    const required = event.kind === 'remove' ? [] : event.required;
    const missing = required.filter((name) => inventory?.installed(name) !== true);
    const names: string[] = [];
    const added: string[] = [];
    const pending: string[] = [];
    for (const name of new Set([...at.names, ...required])) {
        const state = origin(at, name, inventory, event);
        if (state !== undefined) {
            names.push(name);
        }
        if (state === 'added' || state === 'suspended') {
            added.push(name);
        }
        if (state === 'pending' || state === 'suspended') {
            pending.push(name);
        }
    }
    const begun = incomplete(at, inventory, event, missing);
    return {
        missing,
        removable: removable(at.plugin, added, inventory, event),
        record: {
            plugin: at.plugin,
            names,
            added,
            ...(begun ? { begun: true } : {}),
            ...(pending.length > 0 ? { pending } : {}),
        },
    };
}

function removable(
    plugin: string,
    added: readonly string[],
    inventory: Inventory | undefined,
    event: Finish | Plan | Remove,
): readonly string[] {
    if (event.kind !== 'remove' || inventory === undefined) {
        return [];
    }
    const others = event.others ?? [];
    return added.filter(
        (name) =>
            inventory.present(name) &&
            !others.some((other) => other.plugin !== plugin && other.names.includes(name)),
    );
}
