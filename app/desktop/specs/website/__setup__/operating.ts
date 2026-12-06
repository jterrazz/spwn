import type { Engine } from '../../../src/application/gateway/engine.ts';
import type { Operation } from '../../../src/application/operations/state.ts';

// value: a make of web that runs at its second step of three, its fetch done.
const MAKING: Operation = {
    by: 'owner',
    call: 'machines.create',
    cancellable: true,
    id: 'op-web',
    label: 'Making web',
    started: 0,
    state: 'running',
    steps: [
        { name: 'fetch ubuntu', state: 'done' },
        { name: 'make web', state: 'running' },
        { name: 'start web', state: 'queued' },
    ],
    target: { kind: 'machine', name: 'web' },
};

// value: a make of lab that failed before this window opened, so the window holds its code and not its words.
const FAILED: Operation = {
    by: 'owner',
    call: 'machines.create',
    cancellable: true,
    ended: 1,
    failure: 'machine.no-image',
    id: 'op-lab',
    label: 'Making lab',
    started: 0,
    state: 'failed',
    steps: [],
    target: { kind: 'machine', name: 'lab' },
};

// invariant: a proof's engine whose feed of the operations lists a make that runs and one that failed, neither of a
// invariant: machine the demo lists, so the window draws its tray, a skeleton row and a failed row (LA-L4 finding 4).
export function operating(engine: Engine): Engine {
    return {
        ...engine,
        operations: (heard) => {
            heard({ kind: 'listed', operations: [MAKING, FAILED] });
            return () => undefined;
        },
    };
}
