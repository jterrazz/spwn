import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { FollowInput } from '../../contract/inputs.ts';
import { lastFollowed } from './history.ts';

// value: what a follow would change, said before a person agrees to it.
export async function previewOf(context: Context, machine: Machine, input: FollowInput) {
    const last = await lastFollowed(context, machine);
    const was = last.file === '' ? '' : ` instead of ${last.file}`;
    return {
        steps: [`${machine.name()} will follow ${input.machinefile}${was}.`],
        writes: [`machinefile.follows on ${machine.name()}`],
    };
}
