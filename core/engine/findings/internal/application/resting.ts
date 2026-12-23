import type { Context } from '../../../../kernel/confirmation/context.ts';
import { found, unread } from '../domain/rank.ts';
import type { Draft } from '../domain/rank.ts';
import type { Found } from './findings.ts';

// value: the name of the one check read on a stopped machine.
const name = 'running';

// value: what a stopped machine that should run needs of its owner.
export type Down = (context: Context, machine: string) => Promise<readonly Found[]>;

// invariant: nothing is read on a stopped machine but whether it should run, which what keeps it running says of itself.
export async function resting(
    context: Context,
    machine: string,
    down: Down | undefined,
): Promise<readonly Draft[]> {
    try {
        const read = (await down?.(context, machine)) ?? [];
        return read.map((one) => found(machine, name, one.says, one.repair));
    } catch (error) {
        return [unread(machine, name, error)];
    }
}
