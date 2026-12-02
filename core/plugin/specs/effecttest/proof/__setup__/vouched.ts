import type { App } from '../../../../app.ts';
import { root } from '../../../../app.ts';
import type { Effect, Step } from '../../../../plugin.ts';
import { quoted } from '../../../../quote.ts';
import { taken } from './taken.ts';

// invariant: a step of an effect is an admin step only where the manifest of its plugin says `needs: sudo` for its
// app: one that claims root under a manifest that does not is said, for each value and for the taking back.
export function vouched(
    manifest: { readonly app?: App | undefined },
    given: Effect,
    ...values: readonly string[]
): string[] {
    if (manifest.app !== undefined && root(manifest.app, {})) {
        return [];
    }
    const findings: string[] = [];
    const claims = (how: string, steps: readonly Step[]): void => {
        for (const [at, step] of steps.entries()) {
            if (step.root()) {
                findings.push(
                    `${given.name}: ${how}, step ${String(at + 1)} (${step.does()}) claims root, and the manifest does not say it needs the rights of an administrator`,
                );
            }
        }
    };
    for (const value of values) {
        if (given.set === undefined) {
            break;
        }
        const steps = taken(given.set, value);
        if (!(steps instanceof Error)) {
            claims(`set ${quoted(value)}`, steps);
        }
    }
    claims('undo', given.undo);
    return findings;
}
