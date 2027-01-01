import type { Context } from '../../../../kernel/confirmation/context.ts';

// value: how the owner's ssh reaches a machine this Mac's engine made: the host key pinned for it as its record holds
// it, and its print, each empty when none is, whether that key is another machine's too, the address it runs at now, Spwn's own ssh files written again from the records, and the path of
// Spwn's own configuration.
export type Reaching = {
    readonly address: (context: Context, name: string) => Promise<string>;
    readonly config: string;
    readonly hostKey: (context: Context, name: string) => Promise<string>;
    readonly keyShared: (context: Context, hostKey: string) => Promise<boolean>;
    readonly pinned: (context: Context, name: string) => Promise<string>;
    readonly spell: (context: Context) => Promise<void>;
};

// value: the way in of a fleet whose machines the engine did not make: none is pinned, so none is reached.
export const unreachable: Reaching = {
    address: async () =>
        await Promise.reject(new Error('this engine reaches no machine it did not make')),
    config: '',
    hostKey: async () => await Promise.resolve(''),
    keyShared: async () => await Promise.resolve(true),
    pinned: async () => await Promise.resolve(''),
    spell: async () => {
        await Promise.resolve();
    },
};
