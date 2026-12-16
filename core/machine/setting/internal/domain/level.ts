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
