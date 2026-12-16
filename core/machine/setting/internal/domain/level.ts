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

type Resolution = { readonly from: string; readonly resolved?: string };

// invariant: removing a level changes only its own inheritors, and only when the fallback value differs.
export function afterRemoval(
    row: Resolution,
    removeAll: boolean,
    all: string | undefined,
): string | undefined {
    if (row.from !== (removeAll ? 'all' : 'device-with')) {
        return row.resolved;
    }
    return removeAll ? undefined : all;
}
