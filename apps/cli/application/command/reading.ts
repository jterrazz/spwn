import { planning } from '@spwn/core/engine/engine/contract/planning';

import type { Output } from '../gateway/output.ts';
import type { Composed } from './composed.ts';

// value: how long a read that plans a machine is silent before it says it is still read, in seconds.
const quiet = 4;

export const nothing = (): void => undefined;

// invariant: the plan of another machine asks it one command after another, so a person at this terminal reads, past a
// few seconds, that it goes on and for how long, on one line taken away before the answer; a program that reads data,
// or a terminal with nobody, is told none. What it answers ends the line, once.
export function reading(
    ports: Pick<Composed, 'drawn' | 'named' | 'seat' | 'waiting'>,
    out: Output,
    args: readonly string[],
    machine: string,
): () => void {
    const { drawn, named, seat, waiting } = ports;
    const call = named?.(args)?.[0];
    if (
        waiting?.ticking === undefined ||
        machine === '' ||
        call === undefined ||
        !planning.has(call) ||
        out !== drawn ||
        seat?.here() !== true
    ) {
        return nothing;
    }
    let said = false;
    const stop = waiting.ticking((seconds) => {
        if (seconds >= quiet) {
            said = true;
            waiting.says(`Reading ${machine}: ${String(seconds)} s so far`);
        }
    });
    return () => {
        stop();
        if (said) {
            said = false;
            waiting.says('');
        }
    };
}
