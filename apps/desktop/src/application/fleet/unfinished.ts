import type { Machine, Operation } from './model.ts';

// value: how an installation ends when it did not end well.
const CUT = new Set(['cancelled', 'failed', 'interrupted']);

// value: whether an operation began the setup of a machine, or the machine itself: a part of a Machinefile is neither.
const begins = ({ asked, part, spawn, state }: Operation): boolean =>
    spawn ? state === 'done' : asked?.name === 'machinefile.apply' && part === 'whole';

// invariant: a setup is left to continue only where the engine tells that the last one of that machine was cut,
// invariant: whoever asked it. A machine made again has none, and no reading of a file says that one was begun.
export function isUnfinished(
    operations: readonly Operation[],
    { id, name }: Pick<Machine, 'id' | 'name'>,
): boolean {
    const last = operations
        .filter((one) => (one.target === id || one.target === name) && begins(one))
        .toSorted((one, other) => other.started - one.started)[0];
    return last !== undefined && !last.spawn && CUT.has(last.state ?? '');
}
