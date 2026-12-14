import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Machine as Shown } from '../../contract/documents.ts';
import type { CreateInput } from '../../contract/inputs.ts';
import { hostFailed } from '../../contract/modes.ts';
import { defaultsOf, overridden } from '../domain/defaults.ts';
import type { Machinefiles } from './gateway/host.ts';
import type { Machines } from './machines.ts';

// invariant: a machine is an instance of the Machinefile it is made from (ADR-029, I1): `--from` reads the file's
// `image:` and `size:` once, as defaults (K7), each flag typed winning over its default, before anything is made; makes
// the machine; then has it follow that file, so nothing is applied until the owner asks. A file that cannot be read,
// or whose defaults are no image or no size, makes nothing; a follow refused leaves the machine made, and says why; a
// build handed no reader of Machinefiles makes nothing from one.
export async function instance(
    machines: Machines,
    machinefiles: Machinefiles | undefined,
    context: Context,
    input: CreateInput,
): Promise<Shown> {
    const file = input.from;
    if (file === '') {
        return await machines.create(context, input);
    }
    if (machinefiles === undefined) {
        throw hostFailed.because(file, new Error('this build reads no Machinefile for a create'));
    }
    const defaults = defaultsOf(await machinefiles.resolved(context, file));
    const made = await machines.create(context, overridden(input, defaults));
    await machinefiles.follow(context, made.id, file);
    return made;
}
