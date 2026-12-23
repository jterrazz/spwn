import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import type { Admin } from '../../../../system/contract/root.ts';

// value: the machines of this Mac as the vault hands them a secret: whether the guest is proved to be the one Spwn made,
// whether it is stopped, the system it runs, a step run in it as root, which fails when the step does, and a command run in
// it with what it reads on its input. It is told the status a command ended with and nothing the guest wrote, which could
// be the value.
export type Guests = {
    readonly proved: (context: Context, machine: string) => Promise<boolean>;
    readonly rooted: (context: Context, machine: string, step: Admin) => Promise<void>;
    readonly run: (
        context: Context,
        machine: string,
        command: readonly string[],
        input?: Value,
    ) => Promise<number>;
    readonly stopped: (context: Context, machine: string) => Promise<boolean>;
    readonly system: (context: Context, machine: string) => Promise<string>;
};

async function nowhere(): Promise<never> {
    return await Promise.reject(new Error('this engine runs no machine'));
}

// value: the machines of a Mac that runs none: none is proved, so none is handed anything.
export const noGuests: Guests = {
    proved: async () => await Promise.resolve(false),
    rooted: nowhere,
    run: nowhere,
    stopped: async () => await Promise.resolve(false),
    system: async () => await Promise.resolve(''),
};
