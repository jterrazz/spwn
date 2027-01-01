import { from, silent } from '../../kernel/failure/mode.ts';
import type { Mode } from '../../kernel/failure/mode.ts';
import { noMachine, unreachable } from './host.ts';

// value: what says the failure of a machine that was asked in the words of the API: not there for one of the modes
// handed (`absent`), silent as it is, and unreachable for any other.
export function reachedBy(
    absent: readonly Mode[],
): <T>(name: string, asked: Promise<T>) => Promise<T> {
    const codes = new Set(absent.map((mode) => mode.code));
    return async (name, asked) => {
        try {
            return await asked;
        } catch (error) {
            const { mode } = from(error);
            if (codes.has(mode.code)) {
                throw noMachine.of(name);
            }
            throw mode === silent ? from(error) : unreachable.because(name, error);
        }
    };
}
