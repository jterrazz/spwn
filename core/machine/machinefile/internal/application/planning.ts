import { keptOf, leafed, recordedOf, stopOf, withDocuments } from '../../../../extension/filed.ts';
import type { Key, Prepared } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { asOne } from '../../../../kernel/confirmation/sharing.ts';
import { shownWords } from '../../../../kernel/secret/address.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Notice, Step as Shown } from '../../contract/documents.ts';
import { keyRefused } from '../../contract/modes.ts';
import { gone, inPhase, ordered, waiting } from '../domain/machinefile.ts';
import type { Declared, Sum } from '../domain/machinefile.ts';
import { remarked } from './remarks.ts';

// value: one step of a plan, with the key that asked for it, and whether it takes back what the key installed.
export type Planned = { readonly key: string; readonly removes: boolean; readonly step: Step };

// value: one key of the file, in the order of the plan, with the steps its owner answered for it, then, asked to
// remove, the steps that take back what it installed and the file no longer lists. For a key whose owner carries out
// its own steps, the act that carries out these steps and no other, and what its plan says with no step.
export type Keyed = {
    readonly key: string;
    readonly wanted: string;
    readonly held: boolean;
    readonly steps: readonly Step[];
    readonly removes: readonly Step[];
    readonly notices?: readonly string[];
    readonly carry?: Prepared['carry'];
    readonly left?: Key['left'];
    readonly recorded?: string;
};

// value: what a key's plan says with no step, kept as the core's own copy; nothing when it says nothing.
export function noticed(plan: Prepared): Pick<Keyed, 'notices'> {
    const notices = plan.notices ?? [];
    return notices.length === 0 ? {} : { notices: [...notices] };
}

// value: what the keys of a plan say with no step, each sentence by its key; nothing when none says anything.
export function noticesOf(keys: readonly Keyed[]): { readonly notices?: readonly Notice[] } {
    const notices = keys.flatMap((k) => (k.notices ?? []).map((says) => ({ key: k.key, says })));
    return notices.length === 0 ? {} : { notices };
}

// value: what a key's owner is asked with: the context, the machine, the owner itself, every document of the file,
// and what the record of the file keeps for each key, none when it is not read.
type Ask = {
    readonly context: Context;
    readonly machine: Machine;
    readonly owner: Key;
    readonly declared: Declared;
    readonly record: Declared;
};

export function flat(keys: readonly Keyed[]): readonly Planned[] {
    return keys.flatMap((k) => [
        ...k.steps.map((step) => ({ key: k.key, removes: false, step })),
        ...k.removes.map((step) => ({ key: k.key, removes: true, step })),
    ]);
}

export function shown(steps: readonly Planned[]): readonly Shown[] {
    return steps.map((p) => ({
        key: p.key,
        does: p.step.does(),
        run: shownWords(p.step.run()).join(' '),
        ...(p.step.root() ? { root: true } : {}),
        ...(p.removes ? { removes: true } : {}),
    }));
}

export function summed(steps: readonly Planned[]): readonly Sum[] {
    return steps.map((p) => ({
        key: p.key,
        does: p.step.does(),
        run: p.step.run(),
        ...(p.step.files().length > 0 ? { files: p.step.files() } : {}),
        ...(p.step.unknown()[1] ? { unknown: p.step.unknown()[0] } : {}),
        ...(p.step.root() ? { root: true } : {}),
        ...(p.removes ? { removes: true } : {}),
    }));
}

function listed(owner: Key, document: string): readonly string[] {
    return document === '' || document === 'null' || owner.items === undefined
        ? []
        : owner.items(document);
}

// value: the items of the document the record keeps for a key that the wanted one no longer lists; a key that answers
// what its record keeps reads that record by its own `kept` (`keptOf`).
function goneOf(owner: Key, recorded: string, wanted: string): readonly string[] {
    const keeps = keptOf(owner);
    const kept =
        keeps === undefined || recorded === '' || recorded === 'null'
            ? listed(owner, recorded)
            : keeps(recorded);
    return gone(kept, listed(owner, wanted));
}

// value: the error an owner threw, as an error.
export function errorOf(thrown: unknown): Error {
    return thrown instanceof Error ? thrown : new Error(String(thrown));
}

// invariant: a key is handed for removal only the items of the document its record keeps that the wanted one no longer
// lists, and is never asked with none; of what it answers, only the removals of those items are kept, so nothing the
// record does not list is ever taken back, whatever the key answers.
async function removes(ask: Ask, recorded: string, wanted: string): Promise<readonly Step[]> {
    const { owner } = ask;
    const items = goneOf(owner, recorded, wanted);
    if (items.length === 0 || owner.remove === undefined) {
        return [];
    }
    const removals = await owner.remove(ask.context, ask.machine, items);
    return removals
        .filter((removal) => items.includes(removal.item))
        .flatMap((removal) => removal.steps);
}

// invariant: a key that carries out its own steps is handed, asked to remove, only the items its record lists and the
// wanted document no longer does, as any key is; a removal it answers of any other item refuses its whole plan, since
// the core cannot take one removal out of an act the key carries out itself. The steps kept are the core's own copy,
// taken here, so what the key still holds of them never changes what was shown, digested and authorized. It is asked in
// a context that holds every document of the file and what the record keeps for each key, and the document it answers
// for its record (`recording`) is the one kept, held or not.
async function prepared(ask: Ask, k: Keyed, recorded: string | undefined): Promise<Keyed> {
    const { owner } = ask;
    const { prepare } = owner;
    if (prepare === undefined) {
        return k;
    }
    let items: readonly string[] = [];
    let plan: Prepared;
    try {
        items = recorded === undefined ? [] : goneOf(owner, recorded, k.wanted);
        plan = await prepare(
            withDocuments(ask.context, ask.declared, ask.record),
            ask.machine,
            k.held ? k.wanted : '',
            items,
        );
    } catch (error) {
        throw keyRefused.because(k.key, error);
    }
    const stranger = plan.removes.find((removal) => !items.includes(removal.item));
    if (stranger !== undefined) {
        throw keyRefused.of(
            `${k.key}: it would take back ${stranger.item}, which the record of the file does not list`,
        );
    }
    const answered = recordedOf(plan);
    const taken: Keyed = {
        ...k,
        removes: plan.removes.flatMap((removal) => [...removal.steps]),
        steps: [...plan.steps],
        ...noticed(plan),
        ...(plan.carry === undefined ? {} : { carry: plan.carry }),
        ...(answered === undefined ? {} : { recorded: answered }),
    };
    if (taken.steps.length + taken.removes.length > 0 && taken.carry === undefined) {
        throw keyRefused.of(`${k.key}: it answered steps and nothing that carries them out`);
    }
    return taken;
}

// value: what the brick asks of the keys of the program: each by its name, and what each waits on.
export type Owners = {
    readonly keys: readonly Key[];
    readonly owner: (name: string) => Key | undefined;
    readonly owned: readonly string[];
    readonly waits: ReadonlyMap<string, readonly string[]>;
    readonly leafed: ReadonlySet<string>;
};

export function ownersOf(keys: readonly Key[]): Owners {
    const byName = new Map(keys.map((key) => [key.name, key]));
    return {
        keys,
        leafed: new Set(keys.filter(leafed).map((key) => key.name)),
        owned: keys.map((key) => key.name),
        owner: (name) => byName.get(name),
        waits: new Map(keys.map((key) => [key.name, key.waits])),
    };
}

// value: the steps of one key, and, when the record of the file is handed (`recorded`, its document for the key, empty
// for none), the steps that take back what it lists and the file no longer does. A key the rest of its file stops has
// no step, and says why.
async function keyedOf(ask: Ask, k: Keyed, recorded: string | undefined): Promise<Keyed> {
    const { context, declared, machine, owner } = ask;
    const stop = k.held ? stopOf(owner, declared) : undefined;
    if (stop !== undefined) {
        return { ...k, notices: [stop] };
    }
    if (owner.prepare !== undefined) {
        return await prepared(ask, k, recorded);
    }
    try {
        const steps =
            k.held && owner.plan !== undefined ? await owner.plan(context, machine, k.wanted) : [];
        const taken =
            recorded !== undefined && owner.remove !== undefined
                ? await removes(ask, recorded, k.wanted)
                : [];
        return {
            ...k,
            removes: [...taken],
            steps: [...steps],
            ...(await remarked(ask, k.wanted, steps)),
        };
    } catch (error) {
        throw keyRefused.because(k.key, error);
    }
}

// value: the names a plan reads, in the file's order: asked to remove, every key whose owner takes back what it
// installed too, the ones the file no longer holds included.
function namesOf(declared: Declared, owners: Owners, removing: boolean): readonly string[] {
    const names = [...ordered([...declared.keys()], owners.owned)];
    const takers = owners.keys.filter(
        (key) => key.remove !== undefined || key.prepare !== undefined,
    );
    for (const key of removing ? takers : []) {
        if (!names.includes(key.name)) {
            names.push(key.name);
        }
    }
    return names;
}

// invariant: a key is in the plan when the file holds it, when it takes something back, or when the record its plan
// answered is not the one the record of the file keeps for it, so a key the file left is recorded as it answered.
function planning(read: Keyed, record: ReadonlyMap<string, string>): boolean {
    const answered = read.recorded !== undefined && read.recorded !== (record.get(read.key) ?? '');
    return read.held || read.removes.length > 0 || (read.notices?.length ?? 0) > 0 || answered;
}

// invariant: a plan refuses what a validation refuses: every key the file declares whose owner does not accept its
// document is refused before any key is planned, whatever phase is planned (E2E-FIX-A #10: `update-at: 25:99`).
function accepted(declared: Declared, owners: Owners): void {
    for (const [name, wanted] of declared) {
        const said = owners.owner(name)?.accepts?.(wanted);
        if (said !== undefined) {
            throw keyRefused.because(name, said);
        }
    }
}

// invariant: a plan reads the keys of one part of a machine's life, apply when none is named: a key planned in
// another is left out of it. Asked to remove, every key of that part whose owner takes back what it installed is
// read, the ones the file no longer holds included, each handed what the record of the file keeps for it. The record
// is read for a plan that keeps none too when a key of it keeps its own record (`keeps`), which is handed it. The keys
// share what they read of the machine for this plan alone (`asOne`).
export async function planned(
    context: Context,
    machine: Machine,
    given: {
        readonly declared: Declared;
        readonly owners: Owners;
        readonly part: string;
        readonly recorded: ReadonlyMap<string, string> | undefined;
        readonly record: () => Promise<ReadonlyMap<string, string>>;
    },
): Promise<readonly Keyed[]> {
    const { declared, owners, part, recorded } = given;
    const names = namesOf(declared, owners, recorded !== undefined);
    accepted(declared, owners);
    const keeping = names.some((name) => {
        const owner = owners.owner(name);
        return owner !== undefined && inPhase(owner.phase, part) && keptOf(owner) !== undefined;
    });
    const record = recorded ?? (keeping ? await given.record() : new Map<string, string>());
    return await asOne(context, async (reading) => {
        const keys: Keyed[] = [];
        for (const name of waiting(names, owners.waits)) {
            const owner = owners.owner(name);
            if (owner === undefined || !inPhase(owner.phase, part)) {
                continue;
            }
            const wanted = declared.get(name);
            const k: Keyed = {
                held: wanted !== undefined,
                key: name,
                removes: [],
                steps: [],
                wanted: wanted ?? '',
            };
            const kept = recorded === undefined ? undefined : (recorded.get(name) ?? '');
            const read = await keyedOf(
                { context: reading, declared, machine, owner, record },
                k,
                kept,
            );
            if (planning(read, record)) {
                keys.push(read);
            }
        }
        return keys;
    });
}
