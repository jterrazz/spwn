import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { FollowInput } from '../../contract/inputs.ts';
import type { Declared } from '../domain/machinefile.ts';
import { lastFollowed } from './history.ts';
import { flagOf, hourFollowed, updateAtKey } from './night.ts';

export async function previewOf(
    context: Context,
    machine: Machine,
    input: FollowInput,
    declared: Declared,
) {
    const last = await lastFollowed(context, machine);
    const { answered } = hourFollowed({
        declared: declared.get(updateAtKey),
        flag: flagOf(input.nightly, input['no-nightly'] === 'true'),
        last: last.nightly,
        nightly: input.nightly,
    });
    const was = last.file === '' ? '' : ` instead of ${last.file}`;
    const when =
        answered.nightly === undefined ? 'No nightly update' : `Nightly at ${answered.nightly}`;
    return {
        steps: [`${machine.name()} will follow ${input.machinefile}${was}. ${when}.`],
        writes: [`machinefile.follows on ${machine.name()}`],
    };
}
