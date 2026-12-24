import type { Machine } from '../../../../extension/machine.ts';
import type { Plan as Foretold } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { ApplyInput, FollowInput, UpdateInput } from '../../contract/inputs.ts';
import { ordered, phaseOf } from '../domain/machinefile.ts';
import type { Declared } from '../domain/machinefile.ts';
import { declaredOf, pinned, tracked } from './chain.ts';
import type { Files } from './gateway/files.ts';
import { followedOnly, recordOf } from './history.ts';
import { moves } from './moving.ts';
import { picked, requiredRows } from './picking.ts';
import { planned } from './planning.ts';
import type { Keyed, Owners } from './planning.ts';
import { previewOf } from './preview.ts';
import { foretold } from './shown.ts';

// value: what a plan is asked for beside its file: the phase of the machine's life, and whether it also takes back.
export type Asked = { readonly phase: string; readonly remove: boolean };

// value: a plan of every phase that takes nothing back, as a listing and a validation read a file.
export const whole: Asked = { phase: '', remove: false };

// value: where a file is read, and whose keys it may hold.
export type At = { readonly files: Files; readonly machine: Machine; readonly owners: Owners };

export async function planKeys(
    context: Context,
    { files, machine, owners }: At,
    file: string,
    asked: Asked,
): Promise<readonly [readonly Keyed[], ReturnType<typeof pinned>, ReadonlySet<string>]> {
    const part = phaseOf(asked.phase);
    const names = new Set<string>();
    const pins = new Map<string, string>();
    const declared = await declaredOf(files, context, file, { ...owners, names, pins });
    const record = async (): Promise<Declared> => await recordOf(context, machine, file);
    const recorded = asked.remove ? await record() : undefined;
    const given = { declared, owners, part, record, recorded };
    return [await planned(context, machine, given), pinned(pins), names];
}

// value: the keys of an update of a file with the steps that move its items, and the commits its chain read.
export async function movingKeys(
    context: Context,
    { files, machine, owners }: At,
    file: string,
): Promise<{ readonly keys: readonly Keyed[]; readonly pins: ReturnType<typeof pinned> }> {
    const pins = new Map<string, string>();
    const declared = await declaredOf(files, context, file, { ...owners, pins });
    return { keys: await moves(context, machine, declared, owners), pins: pinned(pins) };
}

// value: the rows an apply was asked for, of the file the machine follows, as its plan reads them.
export async function selected(context: Context, at: At, input: ApplyInput) {
    const file = await followedOnly(context, at.machine, input.machinefile);
    const asked = { phase: input.phase, remove: input.remove === 'true' };
    const [all, pins] = await planKeys(context, at, file, asked);
    const pick = picked(all, input.only, at.owners);
    requiredRows(pick);
    return { file, ...pick, pins, ...asked, typed: input };
}

// value: the items an update would move, of the file the machine follows.
export async function moved(context: Context, at: At, input: UpdateInput) {
    const file = await followedOnly(context, at.machine, input.machinefile);
    return { file, ...(await movingKeys(context, at, file)) };
}

// value: what an apply, an update or a follow of a machine would do, read as each reads it, and nothing run.
export type Foresees = {
    readonly apply: (context: Context, input: ApplyInput) => Promise<Foretold>;
    readonly follow: (context: Context, input: FollowInput) => Promise<Foretold>;
    readonly update: (context: Context, input: UpdateInput) => Promise<Foretold>;
};

export function foreseeing(at: At): Foresees {
    const { files, machine, owners } = at;
    return {
        apply: async (context, input) =>
            foretold(machine, await selected(context, at, input), input.seen, 'plan'),
        follow: async (context, input) => {
            const source = tracked(files);
            const declared = await declaredOf(source, context, input.machinefile, owners);
            ordered([...declared.keys()], owners.owned);
            const shared = source.shared() ? Object.keys(source.sources()) : [];
            return await previewOf(context, machine, input, { declared, shared });
        },
        update: async (context, input) =>
            foretold(machine, await moved(context, at, input), input.seen, 'update'),
    };
}
