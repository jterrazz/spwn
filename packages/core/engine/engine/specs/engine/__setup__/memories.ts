import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import type { Reach } from '../../../composition.ts';

const decoder = new TextDecoder();

const yes = async (): Promise<boolean> => await Promise.resolve(true);
const end = '=spwn-end';

// value: what the vault asks of the machines of a space, each a Linux guest proved Spwn's own that runs, and the value each
// was last handed, as a program of it would read it.
export function memories() {
    const held = new Map<string, string>();
    const words: string[] = [];
    return {
        fleet: {
            proved: yes,
            rooted: async () => {
                await Promise.resolve();
            },
            run: async (
                _context: Context,
                machine: string,
                command: readonly string[],
                input?: Value,
            ) => {
                words.push(command.join(' '));
                const plain = input?.reveal();
                if (plain !== undefined) {
                    held.set(machine, decoder.decode(plain).slice(0, -end.length));
                }
                return await Promise.resolve({ exit: 0, output: '' });
            },
            system: async () => await Promise.resolve('linux'),
        },
        // value: what a machine holds once it started with an empty memory, `nothing` when it was handed none.
        started: async (reach: Reach, machine: string): Promise<string> => {
            held.delete(machine);
            await reach.started(background(), machine);
            return held.get(machine) ?? 'nothing';
        },
        words,
    };
}
