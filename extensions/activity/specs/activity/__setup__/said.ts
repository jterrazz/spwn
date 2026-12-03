import { systemOf } from '@spwn/core/engine/extensiontest/systems';
import type { SystemDefinition } from '@spwn/test/double';

// value: what a program prints on a fresh machine of the system, as its model answers it.
export function said(system: SystemDefinition, argv: string): string {
    const answer = systemOf(system)
        .boot()
        .run(argv.split(' ').filter((word) => word !== ''));
    if (answer.exit !== 0) {
        throw new Error(`${argv} on ${system.name}: exit ${String(answer.exit)}`);
    }
    return answer.stdout;
}

// value: the inputs of a rule that it refuses, each told by whether the rule refused it.
export function accepted(refused: readonly string[], read: (said: string) => unknown): string[] {
    return refused.filter((one) => {
        try {
            read(one);
            return true;
        } catch {
            return false;
        }
    });
}
