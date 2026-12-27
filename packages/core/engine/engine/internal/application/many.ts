import type { Ran } from '../../../../extension/machine.ts';
import { failed } from '../../../system/contract/errors.ts';

// value: how many names one command is asked, and how many characters it answers before it leaves the next names to
// another command: with one file more at the bound, less than the mebibyte a run may say.
const together = 256;
export const enough = 512 * 1024;

// value: what a command asked many names said of each, in their order: its status and its words.
function saidOf(output: string): readonly (readonly [exit: number, words: string])[] {
    return output
        .split(/^:/mu)
        .slice(1)
        .map((one) => {
            const end = one.indexOf('\n');
            return [Number(one.slice(0, end)), one.slice(end + 1)] as const;
        });
}

// invariant: every name is asked, a few hundred in one command: one a command did not come to is asked by the next, and
// a command that ends otherwise, or says nothing of any, fails them all.
export async function each<T>(
    machine: string,
    run: (names: readonly string[]) => Promise<Ran>,
    names: readonly string[],
    answered: (name: string, exit: number, words: string) => T | undefined,
): Promise<ReadonlyMap<string, T>> {
    const found = new Map<string, T>();
    let left = [...new Set(names)];
    while (left.length > 0) {
        const asked = left.slice(0, together);
        const ran = await run(asked);
        const spoke = saidOf(ran.output);
        if (ran.exit !== 0 || spoke.length === 0 || spoke.length > asked.length) {
            throw failed.of(
                `${machine}: ${String(asked.length)} names answered exit ${String(ran.exit)}`,
            );
        }
        for (const [at, [exit, words]] of spoke.entries()) {
            const name = asked[at] ?? '';
            const one = answered(name, exit, words);
            if (one !== undefined) {
                found.set(name, one);
            }
        }
        left = left.slice(spoke.length);
    }
    return found;
}
