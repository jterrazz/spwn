export type Choices = {
    readonly all: string | undefined;
    readonly device: string | undefined;
    readonly withMachines: string | undefined;
    readonly machine: string | undefined;
    readonly host: boolean;
};

export function resolve(choices: Choices): {
    readonly resolved: string | undefined;
    readonly from: 'all' | 'device-with' | 'machine' | 'none';
} {
    const local = choices.host ? choices.device : choices.machine;
    if (local !== undefined) {
        return { resolved: local, from: 'machine' };
    }
    if (choices.withMachines !== undefined) {
        return { resolved: choices.withMachines, from: 'device-with' };
    }
    if (choices.all !== undefined) {
        return { resolved: choices.all, from: 'all' };
    }
    return { resolved: undefined, from: 'none' };
}

// value: the choices made above a machine, with the levels a change answers for: the one it sets, or for a removal each
// one a machine can fall back to.
export type Shared = Pick<Choices, 'all' | 'withMachines'> & { readonly asked?: readonly string[] };
type Local = Omit<Choices, keyof Shared>;

export function replacing(before: Shared, scope: string, value?: string): Shared {
    const level = scope === 'all' ? 'all' : 'device-with';
    const asked = value === undefined ? ['all', 'device-with'] : [level];
    return scope === 'all'
        ? { ...before, all: value, asked }
        : { ...before, withMachines: value, asked };
}

// invariant: only the choice being changed differs between resolutions. A pending machine write belongs to refresh.
export function decide(local: Local, before: Shared, after: Shared, nextLocal: Local = local) {
    const previous = resolve({ ...local, ...before });
    const next = resolve({ ...nextLocal, ...after });
    return { ...next, previous, changed: previous.resolved !== next.resolved };
}
