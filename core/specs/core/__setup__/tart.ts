import type { Machine } from '@spwn/test/double';

import type { Command, Ran, Runner } from '../../../engine/system/contract/local.ts';

// value: the PATH and the variable every run of the engine's own `tart` is handed, and no other.
const environment = ['PATH=/usr/bin:/bin:/usr/sbin:/sbin', 'TART_HOME='];

// invariant: a run of `tart` is answered by the double only when it is the engine's own `tart`, handed the engine's
// folder of guests and nothing else; any other run is a finding the proof fails on.
export function tartOf(
    double: Machine,
    place: { readonly binary: string; readonly guests: string },
    seen: { readonly asked: string[][]; readonly unanswered: string[] },
): Runner {
    const { binary } = place;
    const { unanswered } = seen;
    const want = [environment[0], `${environment[1]}${place.guests}`];
    return {
        run: async (_context, command: Command): Promise<Ran> => {
            const env = command.env ?? [];
            const args = command.args ?? [];
            seen.asked.push([...args]);
            if (
                command.program !== binary ||
                env.length !== want.length ||
                env.some((one, at) => one !== want[at])
            ) {
                unanswered.push(`${command.program} ${args.join(' ')}: env ${env.join(' ')}`);
                return await Promise.resolve({ errors: '', exit: 127, output: '' });
            }
            try {
                const said = double.run({ argv: ['tart', ...args] });
                return { errors: said.stderr, exit: said.exit, output: said.stdout };
            } catch (error) {
                const why = error instanceof Error ? error.message : String(error);
                unanswered.push(why);
                return { errors: why, exit: 127, output: '' };
            }
        },
    };
}
