// value: the scope that holds every machine there is.
export { everywhere } from '../kernel/page/navigation.ts';

// value: why a machine of a scope has no answer: the code of the refusal and its sentence, or the words of what broke.
export type Missed = {
    readonly code?: string;
    readonly why: string;
};

// value: one machine of a scope, as a read over many machines answers it: the machine, and what its read answered, or
// why it answered nothing.
// invariant: exactly one of `answer` and `missed` is said.
export type Row<Out> = {
    readonly target: string;
    readonly answer?: Out;
    readonly missed?: Missed;
};

// value: a read written for one machine, answered for each machine of a scope: `all`, or the name of one machine, then
// one row per machine in the order the machines are listed. A machine that could not be read is a row that says why,
// never a failed read.
export type Scoped<Out> = {
    readonly scope: string;
    readonly rows: readonly Row<Out>[];
};
