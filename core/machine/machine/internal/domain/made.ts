import { notRunning, unmade } from '../../contract/modes.ts';
import type { Machine } from './machine.ts';

// invariant: a machine not made yet has nothing to start, to stop, to keep nor to edit.
export function whole(machine: Machine): void {
    if (machine.state === 'not-made') {
        throw unmade.of(machine.name);
    }
}

// invariant: only a running machine runs a command, and one never made is not said stopped.
export function runs(machine: Machine): void {
    if (machine.state !== 'running') {
        throw (machine.state === 'not-made' ? unmade : notRunning).of(machine.name);
    }
}
