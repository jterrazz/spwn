import { stands } from '../../../../extension/filed.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Plan as Foretold } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { ApplyInput, FollowInput, UpdateInput } from '../../contract/inputs.ts';
import { planChanged } from '../../contract/modes.ts';
import { ordered, phaseOf } from '../domain/machinefile.ts';
import type { Declared } from '../domain/machinefile.ts';
import { declaredOf, pinned } from './chain.ts';
import type { Files } from './gateway/files.ts';
import { followedOnly, recordOf } from './history.ts';
import { moves } from './moving.ts';
import { picked, requiredRows } from './picking.ts';
import { planned } from './planning.ts';
import type { Keyed, Owners } from './planning.ts';
import { previewOf } from './preview.ts';
import { foretold } from './shown.ts';

// value: what a plan is asked for beside its file: the phase of the machine's life, whether it also takes back, and the
// keys it is asked for alone.
export type Asked = {
    readonly only?: null | string;
    readonly phase: string;
    readonly remove: boolean;
};

// value: a plan of every phase that takes nothing back, as a listing and a validation read a file.
export const whole: Asked = { phase: '', remove: false };

// value: where a file is read, and whose keys it may hold.
export type At = { readonly files: Files; readonly machine: Machine; readonly owners: Owners };

// value: a chain as it was read: what it declares, and the commits of its shared sources.
type Written = { readonly declared: Declared; readonly pins: ReturnType<typeof pinned> };

function told({ declared, pins }: Written): string {
    return JSON.stringify([[...declared], pins]);
}

// invariant: the machine is read with the engine's turn lent, so the file is read again once it answered: one written
// meanwhile is planned anew by whoever asked, and nothing of the old one runs.
async function still(context: Context, at: At, file: string, before: Written): Promise<void> {
    const pins = new Map<string, string>();
    const declared = await declaredOf(at.files, context, file, { ...at.owners, pins });
    if (told({ declared, pins: pinned(pins) }) !== told(before)) {
        throw planChanged.of(file);
    }
}

// invariant: keys whose absence means none are planned alone when an apply asks for them alone: they are read on this
// computer, so a scope is given or withdrawn on a stopped machine, whatever its other keys would ask of it.
function aloneOf(only: null | string | undefined, owners: Owners): ReadonlySet<string> | undefined {
    const names = new Set((only ?? '').split(','));
    const standing = owners.keys.filter((key) => names.has(key.name) && stands(key));
    return standing.length === names.size ? names : undefined;
}

export async function planKeys(
    context: Context,
    { files, machine, owners }: At,
    file: string,
    asked: Asked,
): Promise<
    readonly [
        keys: readonly Keyed[],
        pins: ReturnType<typeof pinned>,
        names: ReadonlySet<string>,
        declared: Declared,
    ]
> {
    const part = phaseOf(asked.phase);
    const names = new Set<string>();
    const pins = new Map<string, string>();
    const origins = new Map<string, string>();
    const declared = await declaredOf(files, context, file, { ...owners, names, origins, pins });
    const record = async (): Promise<Declared> => await recordOf(context, machine, file);
    const recorded = asked.remove ? await record() : undefined;
    const alone = aloneOf(asked.only, owners);
    const given = { alone, declared, origins, owners, part, record, recorded };
    return [await planned(context, machine, given), pinned(pins), names, declared];
}

// value: the keys of an update of a file with the steps that move its items, and the commits its chain read.
async function movingKeys(
    context: Context,
    { files, machine, owners }: At,
    file: string,
): Promise<Written & { readonly keys: readonly Keyed[] }> {
    const pins = new Map<string, string>();
    const declared = await declaredOf(files, context, file, { ...owners, pins });
    return { declared, keys: await moves(context, machine, declared, owners), pins: pinned(pins) };
}

// value: the rows an apply was asked for, of the file the machine follows, as its plan reads them.
export async function selected(context: Context, at: At, input: ApplyInput) {
    const file = await followedOnly(context, at.machine, input.machinefile);
    const asked = { phase: input.phase, remove: input.remove === 'true' };
    const [all, pins, , declared] = await planKeys(context, at, file, {
        ...asked,
        only: input.only,
    });
    await still(context, at, file, { declared, pins });
    const pick = picked(all, input.only, at.owners);
    requiredRows(pick);
    return { file, ...pick, pins, ...asked, typed: input };
}

// value: the items an update would move, of the file the machine follows.
export async function moved(context: Context, at: At, input: UpdateInput) {
    const file = await followedOnly(context, at.machine, input.machinefile);
    const read = await movingKeys(context, at, file);
    await still(context, at, file, read);
    return { file, keys: read.keys, pins: read.pins };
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
            const declared = await declaredOf(files, context, input.machinefile, owners);
            ordered([...declared.keys()], owners.owned);
            return await previewOf(context, machine, input);
        },
        update: async (context, input) =>
            foretold(machine, await moved(context, at, input), input.seen, 'update'),
    };
}
