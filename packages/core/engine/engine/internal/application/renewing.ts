import { isPlanning } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import { app, program } from '../../../../kernel/configuration/place.ts';
import type { Finding } from '../../contract/life.ts';
import { busy } from '../../contract/status.ts';
import type { Process } from './gateway/process.ts';

// value: what a restart does to an engine whose program was replaced while it ran.
export const renews = `${app} was replaced since it opened, so the app itself opens again within seconds, as the new program, with another pid`;

// value: the finding of an engine whose program was replaced; none otherwise.
export async function outdatedIn(running: Process): Promise<readonly Finding[]> {
    return (await running.replaced?.()) === true
        ? [
              {
                  check: 'engine',
                  says: `${app} was replaced on this Mac since it opened, and what runs is still the program before`,
                  repair: `run \`${program} restart\`, which opens the new one`,
              },
          ]
        : [];
}

// invariant: the new program is opened by another process, which can hold nothing of what this one runs, so a restart
// that would open it is refused while an operation runs, whatever word it is given: no act is cut for an update.
export async function renewed(running: Process): Promise<boolean> {
    if ((await running.replaced?.()) !== true) {
        return false;
    }
    const acts = running.running?.() ?? [];
    if (acts.length > 0) {
        throw busy.of(`opening the new ${app}: what runs now has to end first: ${acts.join(', ')}`);
    }
    return true;
}

// invariant: the refusal comes before the question that would offer to cancel what runs.
export function cutsNone(handler: Handler, running: Process): Handler {
    return {
        invoke: async (context, raw, each) => {
            if (!isPlanning(context)) {
                await renewed(running);
            }
            return await handler.invoke(context, raw, each);
        },
        meta: () => handler.meta(),
    };
}
