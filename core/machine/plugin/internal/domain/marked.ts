import { writes, writesUnknown } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';

// invariant: a step of a plugin a Machinefile's key plans again since its file changed says so in its words, with the
// plugin's whole sum now, so the digest of the plan names the very bytes the day's apply consents to, a byte that
// changes no other word of a step included; it runs the same command, as the same user, and says the same writes. A plugin that
// did not change keeps its step as it was.
export function marked(step: Step, changed: string | undefined): Step {
    if (changed === undefined) {
        return step;
    }
    const does = `${step.does()}; changed since its install, its sum now ${changed}`;
    const [why, unknown] = step.unknown();
    const copy = unknown
        ? writesUnknown(does, step.run(), why)
        : writes(does, step.run(), ...step.files());
    return step.root() ? copy.asRoot() : copy;
}
