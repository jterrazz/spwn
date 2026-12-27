import { messageOf } from '@spwn/test/double';
import type { HeldMachine } from '@spwn/test/double';

import type { Step } from '../../../../plugin.ts';
import { quoted } from '../../../../quote.ts';

// value: where a run is said, the value it sets, and what the run is: `set`, `undo`, or a set again.
export type Place = { readonly phase: string; readonly value: string; readonly where: string };

// value: the findings of steps run in order on a machine: each that the machine refuses, and each that exits other than 0.
export function play(machine: HeldMachine, place: Place, steps: readonly Step[]): string[] {
    const findings: string[] = [];
    for (const [at, step] of steps.entries()) {
        const argv = step.run();
        const said = `${place.where}: ${place.phase} ${quoted(place.value)}, step ${String(at + 1)} (${step.does()})`;
        // invariant: a held machine takes no input, so a step that is handed one is never judged as if it had none.
        if (step.input() !== undefined) {
            findings.push(
                `${said}: it is handed an input, which no fake system takes: prove it on a real shell`,
            );
            continue;
        }
        try {
            const answer = machine.run(argv);
            if (answer.exit !== 0) {
                findings.push(`${said}: \`${argv.join(' ')}\` exits ${String(answer.exit)}`);
            }
        } catch (error) {
            findings.push(`${said}: ${messageOf(error)}`);
        }
    }
    return findings;
}
