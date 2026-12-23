import type { Mode } from './mode.ts';
import { Restated } from './restated.ts';

// value: the refusal of a plan that holds a private input, given back to an engine that cannot tell it from another:
// the mark of that input ended with the engine that showed it (`markedBy`), so nothing is said to have changed.
export class Unread extends Restated {
    constructor(changed: Mode) {
        super(changed, {
            when: 'read the plan again, nothing ran: it holds an address given privately, which Spwn forgets when it starts again',
        });
    }
}
