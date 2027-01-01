import { calledBy } from '../../../../kernel/call/caller.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
import type { Machine as Shown } from '../../contract/documents.ts';
import type { CreateInput } from '../../contract/inputs.ts';
import {
    badMachinefile,
    hostFailed,
    pressNeeded,
    previewUncoverable,
    previewUnread,
    unfollowed,
} from '../../contract/modes.ts';
import { defaultsOf, imageKey, overridden, sizeKey } from '../domain/defaults.ts';
import { InvalidQuantityError } from '../domain/machine.ts';
import type { Machinefiles, Untied } from './gateway/host.ts';
import type { Machines } from './machines.ts';

const untied: Readonly<Record<Untied, Mode>> = {
    spent: pressNeeded,
    uncoverable: previewUncoverable,
    unread: previewUnread,
};

// invariant: a machine is an instance of the Machinefile it is made from: `--from` reads the file's
// `image:` and `size:` once, as defaults, each flag typed winning over its default, before anything is made; makes the
// machine; then has it follow that file, so nothing is applied until the owner asks. A file that cannot be read, or
// that the machine could not follow, is refused as `machine.bad-machinefile`, why said, and makes nothing, as does one
// whose defaults are no image or no size; a follow refused once the machine is made leaves it made, and says so by its
// name, and why; a build handed no reader of Machinefiles makes nothing from one. A create tied to a preview is refused
// before it makes anything when that preview is not this engine's of the file as it stands, when it covers no plan, or
// when its word is missing or already used.
export async function instance(
    machines: Machines,
    machinefiles: Machinefiles | undefined,
    context: Context,
    input: CreateInput,
): Promise<Shown> {
    const { ordered, waits } = await resolved(machinefiles, context, input);
    const file = input.from;
    const press = { preview: input.image === '' ? input.preview : '', word: input.press };
    if (press.preview !== '') {
        const why = file === '' ? 'unread' : await machinefiles?.promised(context, file, press);
        if (why !== undefined) {
            throw untied[why].of(input.name);
        }
    }
    const made = await machines.create(context, ordered);
    if (file === '' || !machinefiles) {
        return made;
    }
    try {
        await machinefiles.follow(context, made.id, file, press);
    } catch (error) {
        throw unfollowed.because(`${made.id} was made, and follows no ${file}`, error);
    }
    // invariant: a machine that makes one applies nothing of its file, whatever scope the file gives, secret it needs
    // or protection it asks: the answer names each key that waits for the owner.
    return calledBy(context) === undefined || waits.length === 0 ? made : { ...made, waits };
}

// value: what a create asks once its file is read, and the keys of that file that no create reads.
export type Resolved = { readonly ordered: CreateInput; readonly waits: readonly string[] };

export async function resolved(
    machinefiles: Machinefiles | undefined,
    context: Context,
    input: CreateInput,
): Promise<Resolved> {
    const file = input.from;
    if (file === '') {
        return { ordered: input, waits: [] };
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
    const waits = [...declared]
        .filter(([key, said]) => ![imageKey, sizeKey].includes(key) && !['', 'null'].includes(said))
        .map(([key]) => key)
        .toSorted();
    return { ordered: overridden(input, defaultsOf(declared)), waits };
}
