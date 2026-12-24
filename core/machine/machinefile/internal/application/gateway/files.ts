import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: where the brick reads a Machinefile: each key it declares, by its document as JSON, whether a file of that
// name is there, the commit of the shared source it was read at and where that source comes from, none for a file of the
// project or of a source that is not shared; a file that is there and cannot be read is a failure thrown. `real` is where a
// path ends once its links are followed, a relative one from the project's folder, the path itself when nothing is there; none where nobody can say it.
export type Files = {
    readonly real?: ((path: string) => Promise<string>) | undefined;
    readonly read: (
        context: Context,
        name: string,
    ) => Promise<
        readonly [
            declared: ReadonlyMap<string, string>,
            found: boolean,
            commit?: string,
            origin?: string,
        ]
    >;
};
