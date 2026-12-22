import type { Value } from '../secret/value.ts';
import { Mode } from './mode.ts';

class Unread extends Mode {
    override readonly when =
        'read the plan again, nothing ran: it holds an address given privately, which Spwn forgets when it starts again';
}

// invariant: a digest of a private input ends with its engine (`Value.mark`): a refusal then never says a thing changed.
export function unread(changed: Mode, inputs: readonly (undefined | Value)[]): Mode {
    return inputs.some((one) => one?.lasting() === false) ? new Unread(changed) : changed;
}
