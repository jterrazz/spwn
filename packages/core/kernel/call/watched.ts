import { isWithheld } from '../confirmation/confirmation.ts';
import type { Context } from '../confirmation/context.ts';
import { Mode } from '../failure/mode.ts';
import type { Handler } from './meta.ts';

export class Watched extends Mode {
    readonly requiredFor: (call: string, raw: string) => boolean;
    constructor(
        mode: ConstructorParameters<typeof Mode>[0],
        requiredFor: (call: string, raw: string) => boolean,
    ) {
        super(mode);
        this.requiredFor = requiredFor;
    }
}

// invariant: the far door runs in its own context. A restriction on the caller's context is judged here on the
// very bytes about to leave, after book admission, by this engine's own declaration.
export function beforeSending(
    context: Context,
    calls: readonly Handler[],
    name: string,
    raw: string,
): void {
    if (!isWithheld(context)) {
        return;
    }
    const meta = calls.find((call) => call.meta().name === name)?.meta();
    for (const mode of meta?.errors ?? []) {
        if (mode instanceof Watched && mode.requiredFor(name, raw)) {
            throw mode.of(name);
        }
    }
}
