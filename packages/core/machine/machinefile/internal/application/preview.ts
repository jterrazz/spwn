import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { FollowInput } from '../../contract/inputs.ts';
import type { Declared } from '../domain/machinefile.ts';
import { lastFollowed } from './history.ts';
import { flagOf, hourFollowed, updateAtKey } from './night.ts';

// value: what a follow would change, and what it lets the night do, said before a person agrees to it.
export async function previewOf(
    context: Context,
    machine: Machine,
    input: FollowInput,
    file: { readonly declared: Declared; readonly shared: readonly string[] },
) {
    const last = await lastFollowed(context, machine);
    const { answered } = hourFollowed({
        declared: file.declared.get(updateAtKey),
        flag: flagOf(input.nightly, input['no-nightly'] === 'true'),
        last: last.nightly,
        nightly: input.nightly,
    });
    const was = last.file === '' ? '' : ` instead of ${last.file}`;
    const when =
        answered.nightly === undefined ? 'No nightly update' : `Nightly at ${answered.nightly}`;
    const lets =
        file.shared.length === 0
            ? 'The night only updates what is installed, and new work waits for you'
            : `The night then also applies new work from ${file.shared.join(' and ')}, without asking you again`;
    return {
        steps: [
            `${machine.name()} will follow ${input.machinefile}${was}. ${when}.${answered.nightly === undefined ? '' : ` ${lets}.`}`,
        ],
        writes: [`machinefile.follows on ${machine.name()}`],
    };
}
