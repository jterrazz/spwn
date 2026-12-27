import { changed, Mode } from '@spwn/core/extension';
import type { Call } from '@spwn/core/extension';

import type { Ports } from './ports.ts';
import { throughMac } from './shown.ts';

// value: the type of the failure of a call that ran nothing and waits for its word. One asked again since what it showed
// changed says the Mac itself.
const waiting: Mode['type'] = 'needs-confirmation';

type Waits = { readonly mode: Mode; readonly seen: string; readonly subject: string };

function waits(error: unknown): error is Waits {
    return (
        error instanceof Error &&
        'mode' in error &&
        error.mode instanceof Mode &&
        error.mode.type === waiting &&
        error.mode !== changed &&
        'seen' in error &&
        typeof error.seen === 'string' &&
        'subject' in error &&
        typeof error.subject === 'string'
    );
}

// invariant: a share that waits for its word says, with what it opens, that a guest's Mac would serve it, before the
// word is given: the declaration alone knows no machine. The guest is asked who it is and nothing is changed; one whose
// Tailscale is unclear is refused there, for a word would run nothing.
export function foretold(used: Ports, call: Call): Call {
    const bound: Call = (machine) => {
        const { invoke, meta } = call(machine);
        return {
            invoke: async (context, raw, each) => {
                try {
                    return await invoke(context, raw, each);
                } catch (error) {
                    const mac = waits(error) ? await used.through(context, machine) : undefined;
                    if (!waits(error) || mac === undefined) {
                        throw error;
                    }
                    throw error.mode.asking(
                        `${error.subject}${throughMac(machine, mac)}`,
                        error.seen,
                    );
                }
            },
            meta,
        };
    };
    return call.command === undefined ? bound : Object.assign(bound, { command: call.command });
}
