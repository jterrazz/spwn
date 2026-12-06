import { noMachine } from '../../contract/modes.ts';
import { find } from './machine.ts';
import type { Machine } from './machine.ts';

// invariant: a build guest is no machine to an act by name: it is found by the engine's own steps of its build alone,
// so a stop, a delete, an edit, a start, an exec or a cleanup that names it is refused as no machine (LA-L9B read 1).
export function acted(fleet: readonly Machine[], wanted: string): Machine {
    const found = find(fleet, wanted);
    if (found.build === true) {
        throw noMachine.of(wanted);
    }
    return found;
}
