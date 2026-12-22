import type { Context } from '../kernel/confirmation/context.ts';
import type { Wired } from '../kernel/schema/schema.ts';
import { closed } from './closed.ts';
import type { Machine, Ran } from './machine.ts';
import { refusal, strict } from './strict.ts';
import type { Step } from './vocabulary.ts';

// value: the part of a machine's life a key of its Machinefile is planned in, one of three.
export type Phase = 'apply' | 'boot' | 'image';

// value: what an image bakes, before any machine is born from it.
export const phaseImage: Phase = 'image';
// value: what a machine's first start does.
export const phaseBoot: Phase = 'boot';
// value: the rest, on a machine that runs.
export const phaseApply: Phase = 'apply';

// value: the steps that take back one item a key installed, named as its documents list it.
export type Removal = {
    readonly item: string;
    readonly steps: readonly Step[];
};

// value: one step a key carried out: the words it was shown with, and what it answered.
export type Carried = {
    readonly does: string;
    readonly output: string;
};

// value: the one way a key that carries out its own steps runs an admin step: through the authorization the core holds
// for the plan, which names that step; a step it did not name, or that is no admin step, is refused.
export type AsRoot = (context: Context, admin: Step) => Promise<Ran>;

// value: one plan of a key that carries out its own steps: the steps the core shows, digests and asks the rights
// for, the removals of the items it was handed, what the plan says with no step (`notices`), which the core shows and
// never digests, and the act that carries them out once that plan was approved.
export type Prepared = {
    readonly steps: readonly Step[];
    readonly removes: readonly Removal[];
    readonly notices?: readonly string[];
    // invariant: it carries out the steps it was prepared with and no other, in their order, the removals after, and
    // runs an admin step only through root, which the core hands it holding the one authorization of the whole plan. It
    // answers each step that ran, in order; an error stops it, and what ran before is answered with it. What it left
    // since the plan, with no step, is said last.
    readonly carry?: (
        context: Context,
        root: AsRoot,
    ) => Promise<readonly [readonly Carried[], Error | undefined, (readonly string[])?]>;
};

type Planned = (context: Context, machine: Machine, wanted: string) => Promise<readonly Step[]>;

type Removes = (
    context: Context,
    machine: Machine,
    items: readonly string[],
) => Promise<readonly Removal[]>;

type Prepares = (
    context: Context,
    machine: Machine,
    wanted: string,
    gone: readonly string[],
) => Promise<Prepared>;

// value: what a key says beside its steps, on a machine it plans something on.
type Notes = (context: Context, machine: Machine, wanted: string) => Promise<readonly string[]>;

// value: a key as it is declared: its name, and each concept of it it gives.
type Keyed = {
    readonly accepts?: ((wanted: string) => Error | undefined) | undefined;
    readonly items?: ((document: string) => readonly string[]) | undefined;
    readonly left?: ((output: string) => string | undefined) | undefined;
    readonly name: string;
    readonly notices?: Notes | undefined;
    readonly phase?: Phase | undefined;
    readonly plan?: Planned | undefined;
    readonly prepare?: Prepares | undefined;
    readonly remove?: Removes | undefined;
    readonly update?: Planned | undefined;
    readonly waits?: readonly string[];
};

// value: a top-level key of a Machinefile. Plan answers what would bring the machine to the wanted document, as
// steps the core orders, shows, and runs once approved: a plan itself changes nothing.
export class Key {
    readonly name: string;
    // value: the part of a machine's life the key is planned in; none is `phaseApply`.
    readonly phase: Phase | undefined;
    // value: the keys whose steps this key's steps wait on, by name: the core plans them first, and a step of one of
    // them that fails stops this key's steps too. A key the file does not hold is waited on for nothing.
    readonly waits: readonly string[];
    readonly plan: Planned | undefined;
    // value: what takes back, once asked, the items Spwn installed under the key that the wanted document no longer
    // lists. The core hands it only the items of the document the Machinefile's record keeps for the key, the one whose
    // steps last all ran, less those the wanted document lists, and runs only the removals it answers for those items:
    // what another program installed is never in the record, so it is never taken back. None for a key that takes
    // nothing back.
    readonly remove: Removes | undefined;
    // value: the items a document of the key lists, by name: what bounds a removal. Set with `remove`.
    readonly items: Keyed['items'];
    // value: whether a document is one the key reads, said with no machine in mind; none reads every document.
    readonly accepts: Keyed['accepts'];
    // value: the steps that move each item the wanted document lists as far as the document allows, the newest its
    // range takes and nothing past it, as `machinefile update` asks; the core shows, confirms and runs them as it runs
    // a plan's, and never writes the file. None for a key with nothing that moves.
    readonly update: Planned | undefined;
    // value: a key whose owner carries out its own steps, through the path its own calls take: a record written
    // before a manager runs, a block written through the door of a home. The core asks it, in place of `plan` and
    // `remove`, for one plan: the wanted document, empty when the file no longer holds the key, and the items to take
    // back, the ones the record lists and the wanted document no longer does. Only a brick of the core gives one: the
    // engine refuses an extension's key that does. None for a key whose steps the core runs one by one.
    readonly prepare: Prepares | undefined;

    // value: what is true of the machine as its steps are shown to a person, beside them and never digested, so it can
    // change until they run; a run nobody watches does not ask it.
    readonly notices: Notes | undefined;
    // value: what a step that ended well says it left undone, read from its answer; none when it left nothing.
    readonly left: Keyed['left'];

    // value: a key as declared, or a key that is another with some of its concepts changed.
    constructor(given: Keyed, changed: Partial<Keyed> = {}) {
        const key: Keyed = { ...given, ...changed };
        this.name = key.name;
        this.phase = key.phase;
        this.waits = [...(key.waits ?? [])];
        this.plan = key.plan;
        this.remove = key.remove;
        this.items = key.items;
        this.accepts = key.accepts;
        this.update = key.update;
        this.prepare = key.prepare;
        this.notices = key.notices;
        this.left = key.left;
    }
}

// value: what every key is defined with: its name, the wanted document it reads, the part of a machine's life it is
// planned in, none being `phaseApply`, and the keys whose steps its steps wait on.
type KeyBase<Wanted> = {
    readonly name: string;
    readonly wanted: Wired<Wanted>;
    readonly phase?: Phase;
    readonly after?: readonly string[];
};

// value: a key whose steps the core runs one by one; with `items` and `remove` together, it also takes back by name
// the items its last document listed and the wanted one does not.
type PlannedKey<Wanted> = KeyBase<Wanted> & {
    readonly plan: (context: Context, machine: Machine, wanted: Wanted) => Promise<readonly Step[]>;
    readonly items?: (document: Wanted) => readonly string[];
    readonly notices?: (
        context: Context,
        machine: Machine,
        wanted: Wanted,
    ) => Promise<readonly string[]>;
    readonly left?: (output: string) => string | undefined;
    readonly remove?: (
        context: Context,
        machine: Machine,
        items: readonly string[],
    ) => Promise<readonly Removal[]>;
    readonly prepare?: never;
};

// value: a key whose owner carries out its own steps: items names what a document lists, and prepare answers one plan
// for the wanted document, none when the file no longer holds the key, and the items to take back. Its plan is the
// steps prepare answers for the wanted document alone, so `diff` and a validation read it as any other key.
type PreparedKey<Wanted> = KeyBase<Wanted> & {
    readonly prepare: (
        context: Context,
        machine: Machine,
        wanted: undefined | Wanted,
        gone: readonly string[],
    ) => Promise<Prepared>;
    readonly items: (document: Wanted) => readonly string[];
    readonly plan?: never;
    readonly remove?: never;
};

const keyFields = [
    'after',
    'items',
    'left',
    'name',
    'notices',
    'phase',
    'plan',
    'prepare',
    'remove',
    'wanted',
];

function prepared<Wanted>(definition: PreparedKey<Wanted>): Key {
    const { after = [], items, name, phase, prepare, wanted } = definition;
    const read = (raw: string): undefined | Wanted =>
        raw === '' || raw === 'null' ? undefined : strict(raw, wanted);
    const carried = async (
        context: Context,
        machine: Machine,
        raw: string,
        gone: readonly string[],
    ): Promise<Prepared> => await prepare(context, machine, read(raw), gone);
    return new Key({
        accepts: (raw) => refusal(() => read(raw)),
        items: (raw) => {
            const document = read(raw);
            return document === undefined ? [] : items(document);
        },
        name,
        phase,
        plan: async (context, machine, raw) => {
            const planned = await carried(context, machine, raw, []);
            return planned.steps;
        },
        prepare: carried,
        waits: after,
    });
}

// invariant: a wanted document that is not the key's own is refused before the plan is asked; `items` and `remove`
// are given together or not at all, and `prepare` with neither `plan` nor `remove`.
export function defineKey<Wanted>(definition: PlannedKey<Wanted> | PreparedKey<Wanted>): Key {
    closed('defineKey', 'a key', definition, keyFields);
    if (definition.prepare !== undefined) {
        if (definition.plan !== undefined || definition.remove !== undefined) {
            throw new TypeError(
                'defineKey: a key that prepares its own plan takes no `plan` and no `remove`',
            );
        }
        return prepared(definition);
    }
    const { after = [], items, left, name, notices, phase, plan, remove, wanted } = definition;
    if ((items === undefined) !== (remove === undefined)) {
        throw new TypeError('defineKey: `items` and `remove` are given together, or neither is');
    }
    return new Key({
        accepts: (raw) => refusal(() => strict(raw, wanted)),
        items: items === undefined ? undefined : (raw) => items(strict(raw, wanted)),
        left,
        name,
        notices:
            notices &&
            (async (context, machine, raw) => await notices(context, machine, strict(raw, wanted))),
        phase,
        plan: async (context, machine, raw) => await plan(context, machine, strict(raw, wanted)),
        remove,
        waits: after,
    });
}
