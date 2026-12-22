import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Machine as Shown } from '../../contract/documents.ts';
import type { CreateInput } from '../../contract/inputs.ts';
import { badMachinefile, hostFailed, unfollowed } from '../../contract/modes.ts';
import { defaultsOf, overridden } from '../domain/defaults.ts';
import { InvalidQuantityError } from '../domain/machine.ts';
import type { Machinefiles } from './gateway/host.ts';
import type { Machines } from './machines.ts';

// invariant: a machine is an instance of the Machinefile it is made from (ADR-029, I1): `--from` reads the file's
// `image:` and `size:` once, as defaults (K7), each flag typed winning over its default, before anything is made; makes
// the machine; then has it follow that file, so nothing is applied until the owner asks. A file that cannot be read,
// or that the machine could not follow, is refused as `machine.bad-machinefile`, why said, and makes nothing, as does
// one whose defaults are no image or no size; a follow refused once the machine is made leaves it made, and says so by
// its name, and why; a build handed no reader of Machinefiles makes nothing from one.
export async function instance(
    machines: Machines,
    machinefiles: Machinefiles | undefined,
    context: Context,
    input: CreateInput,
): Promise<Shown> {
    const ordered = await resolved(machinefiles, context, input);
    const made = await machines.create(context, ordered);
    const file = input.from;
    if (file === '' || !machinefiles) {
        return made;
    }
    try {
        const preview = input.image === '' ? input.preview : '';
        await machinefiles.follow(context, made.id, file, { preview, word: input.press });
    } catch (error) {
        throw unfollowed.because(`${made.id} was made, and follows no ${file}`, error);
    }
    return made;
}

export async function resolved(
    machinefiles: Machinefiles | undefined,
    context: Context,
    input: CreateInput,
): Promise<CreateInput> {
    const file = input.from;
    if (file === '') {
        return input;
    }
    if (machinefiles === undefined) {
        throw hostFailed.because(file, new Error('this build reads no Machinefile for a create'));
    }
    const declared = await machinefiles.resolved(context, file).catch((error: unknown) => {
        const reason = held(error)?.unwrap();
        if (reason instanceof InvalidQuantityError) {
            throw reason;
        }
        throw badMachinefile.because(file, error);
    });
    const defaults = defaultsOf(declared);
    return overridden(input, defaults);
}
