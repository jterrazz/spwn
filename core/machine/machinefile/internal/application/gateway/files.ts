import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: where the brick reads a Machinefile: each key it declares, by its document as JSON, and whether a file of
// that name is there; a file that is there and cannot be read is a failure thrown.
export type Files = {
    readonly read: (
        context: Context,
        name: string,
    ) => Promise<readonly [declared: ReadonlyMap<string, string>, found: boolean]>;
};
