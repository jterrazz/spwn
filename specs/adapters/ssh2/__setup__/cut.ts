import { CutError } from '../../../../packages/core/engine/link/internal/infrastructure/door/ran.ts';
import { check } from './checks.ts';
import type { Check } from './checks.ts';
import type { Shell } from './guest.ts';

const empty = Buffer.alloc(0);
const mebi = 2 ** 20;

const textOf = (data: Uint8Array): string => Buffer.from(data).toString();

export const cutOff = async (shell: Shell): Promise<Check> => {
    const name = 'a command cut by its context ends at once with what it printed';
    const began = performance.now();
    try {
        await shell.run({
            cut: AbortSignal.timeout(2000),
            input: empty,
            most: mebi,
            words: ['sh', '-c', 'echo before; sleep 30'],
        });
        return check(name, false, 'it ended by itself');
    } catch (error) {
        const printed = error instanceof CutError ? textOf(error.ran.output) : undefined;
        const took = performance.now() - began;
        return check(
            name,
            printed === 'before\n' && took < 5000,
            `${JSON.stringify(printed)} after ${took.toFixed(0)} ms`,
        );
    }
};

// value: a command cut once its input ended, as every input of a command does as it is sent, is gone from the guest: its
// process is looked for by its own number until it is no more, up to two seconds.
export const cutThere = async (shell: Shell): Promise<Check> => {
    const name = 'a command cut by its context is ended in the guest too';
    const printed = await shell
        .run({
            cut: AbortSignal.timeout(1000),
            input: empty,
            most: mebi,
            words: ['sh', '-c', 'cat >/dev/null; echo "$$"; sleep 30'],
        })
        .catch((error: unknown) => (error instanceof CutError ? error.ran : undefined));
    const number = textOf(printed?.output ?? empty).trim();
    const looked = await shell.run({
        input: empty,
        most: mebi,
        words: [
            'sh',
            '-c',
            'for i in 1 2 3 4 5 6 7 8 9 10; do kill -0 "$1" 2>/dev/null || { echo gone; exit; }; sleep 0.2; done; echo there',
            'sh',
            number,
        ],
    });
    const said = textOf(looked.output).trim();
    return check(name, /^\d+$/u.test(number) && said === 'gone', `${number} is ${said}`);
};
