import { remember } from '../../../../extension/bind.ts';
import type { Key } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { follows } from '../../contract/documents.ts';
import type {
    Applied,
    Diff,
    Explained,
    Following,
    Listing,
    Plan,
    Validation,
} from '../../contract/documents.ts';
import type {
    ApplyInput,
    DiffInput,
    ExplainInput,
    FileInput,
    FollowInput,
    UpdateInput,
    ValidateInput,
} from '../../contract/inputs.ts';
import { noKey } from '../../contract/modes.ts';
import { ordered, phaseOf } from '../domain/machinefile.ts';
import type { Declared } from '../domain/machinefile.ts';
import { Acting } from './acting.ts';
import { carry } from './carry.ts';
import { chainOf, declaredOf, pinned, tracked } from './chain.ts';
import type { Files } from './gateway/files.ts';
import type { Root } from './gateway/root.ts';
import { fileOf, followedOnly, keep, lastFollowed, recordOf, sourceOf } from './history.ts';
import { moves, nightDigest } from './moving.ts';
import { flagOf, hourFollowed, hourRead, updateAt, updateAtKey } from './night.ts';
import { coming, night, nightOf } from './nightly.ts';
import type { Hour, Once } from './nightly.ts';
import { picked, requiredRows } from './picking.ts';
import { errorOf, flat, noticesOf, ownersOf, planned } from './planning.ts';
import type { Keyed, Owners } from './planning.ts';
import { appliedByDay, followedAgain } from './reasons.ts';
import type { Tell } from './reasons.ts';
import { allow, allowed } from './sharing.ts';
import { planDocument, rowOf, seenOf, valuesOf } from './shown.ts';
import { validation } from './validating.ts';

// value: what a plan is asked for beside its file: the phase of the machine's life, and whether it also takes back.
type Asked = { readonly phase: string; readonly remove: boolean };

// value: a plan of every phase that takes nothing back, as a listing and a validation read a file.
const whole: Asked = { phase: '', remove: false };

export class Machinefiles {
    readonly #files: Files;
    readonly #owners: Owners;
    readonly #root: Root | undefined;
    readonly #acting = new Acting();

    // invariant: a key is found by its name among those the program was given and the brick's own `update-at`.
    constructor(files: Files, keys: readonly Key[], root: Root | undefined) {
        this.#files = files;
        this.#owners = ownersOf([...keys, ...updateAt(keys)]);
        this.#root = root;
    }

    async plan(context: Context, machine: Machine, input: FileInput): Promise<Plan> {
        const file = await fileOf(context, machine, input.machinefile);
        const asked = { phase: input.phase, remove: false };
        const [all, pins] = await this.#plan(context, machine, file, asked);
        const pick = picked(all, input.only, this.#owners);
        return planDocument(machine.name(), file, input.phase, { ...pick, pins });
    }

    // invariant: check the whole selection and digest before authorizing any step.
    // Only completed keys advance their record.
    async apply(context: Context, machine: Machine, input: ApplyInput & Once): Promise<Applied> {
        return await this.#acting.held(context, machine, 'an apply', async () => {
            const file = await followedOnly(context, machine, input.machinefile);
            const asked = { phase: input.phase, remove: input.remove === 'true' };
            const [all, pins] = await this.#plan(context, machine, file, asked);
            const pick = picked(all, input.only, this.#owners);
            requiredRows(pick);
            const selected = { file, ...pick, pins, remove: asked.remove };
            const read = seenOf(machine, selected, input.seen, 'plan');
            await input.same?.();
            const done = await carry(context, {
                ...read,
                keep: async (stopped) => {
                    await keep(context, machine, { file, keys: read.keys, stopped });
                },
                machine,
                root: this.#root,
                waits: (key) => this.#owners.waits.get(key) ?? [],
            });
            if (input.only === null && phaseOf(input.phase) === 'apply') {
                await appliedByDay(context, machine);
            }
            return done;
        });
    }

    // invariant: an update moves what the file lists as far as the file allows, and never writes the file: each key
    // whose owner moves its items (`Key.update`) is asked for the steps that move them, for the document the file gives
    // it now, and a key that moves nothing is left out. The steps are shown, confirmed by their digest and run exactly
    // as an apply's: a step that fails stops its key and what waits on it, and admin steps run through the one port of
    // root, asked once. What moved is said, step by step; the record of what was applied is an apply's alone, so an
    // update leaves it as it was. An update with nothing to move asks no word and answers that nothing moved.
    async update(context: Context, machine: Machine, input: UpdateInput & Once): Promise<Applied> {
        return await this.#acting.held(context, machine, 'an update', async () => {
            const file = await followedOnly(context, machine, input.machinefile);
            const { keys, pins } = await this.#moving(context, machine, file);
            const read = seenOf(machine, { file, keys, pins }, input.seen, 'update');
            await input.same?.();
            return await carry(context, {
                ...read,
                keep: undefined,
                machine,
                root: this.#root,
                waits: (key) => this.#owners.waits.get(key) ?? [],
            });
        });
    }

    // invariant: a diff is the plan read key by key, and it never acts: no step runs and no right is asked. A key whose
    // owner plans nothing is present; one it plans a step for is changed, with its steps, and asked with --files, each
    // file those steps would write, or why a step cannot say them.
    async diff(context: Context, machine: Machine, input: DiffInput): Promise<Diff> {
        const file = await fileOf(context, machine, input.machinefile);
        const [keys] = await this.#plan(context, machine, file, { phase: '', remove: false });
        const rows = keys.map((k) => rowOf(k, input.files === 'true'));
        return { machine: machine.name(), file, rows };
    }

    // invariant: following a file of keys this build owns applies nothing, runs nothing and never writes the file: its
    // path is kept, its hour (`hourFollowed`), and the shared sources the night may apply from then on (`allow`).
    async follow(context: Context, machine: Machine, input: FollowInput): Promise<Following> {
        const [last, file] = [await lastFollowed(context, machine), input.machinefile];
        const flag = flagOf(input.nightly, input['no-nightly'] === 'true');
        const source = tracked(this.#files);
        const declared = await declaredOf(source, context, file, this.#owners);
        ordered([...declared.keys()], this.#owners.owned);
        const { answered, kept } = hourFollowed({
            declared: declared.get(updateAtKey),
            flag,
            last: last.nightly,
            nightly: input.nightly,
        });
        await allow(context, machine, file, source.shared() ? source.sources() : []);
        await remember(context, machine, follows, { file, ...kept });
        await followedAgain(context, machine, file, last.file);
        return { machine: machine.name(), file, was: last.file, ...answered };
    }

    // value: the night of a machine (`nightly.ts`), which holds it only once a night came.
    async nightly(context: Context, machine: Machine, at: Date, tell: Tell): Promise<void> {
        const hour: Hour = async (last) =>
            await hourRead(async () => await this.#read(context, last.file), last.nightly);
        if ((await coming(context, machine, at, hour)) === undefined) {
            return;
        }
        const source = tracked(this.#files);
        const scoped = new Machinefiles(source, this.#owners.keys, undefined);
        const every = { only: null, phase: '' };
        await this.#acting.taken(context, machine, 'the night', async () => {
            await night(context, machine, at, {
                allowed: async (file) => await allowed(context, machine, file, source.sources()),
                apply: async (machinefile, same, seen) => {
                    const input = { ...every, machinefile, remove: '', same, seen };
                    await scoped.apply(context, machine, input);
                },
                hour,
                plan: async (machinefile) =>
                    await scoped.plan(context, machine, { ...every, machinefile }),
                tell,
                update: async (file, same, leave) => {
                    const { keys, pins } = await scoped.#moving(context, machine, file);
                    leave(noticesOf(keys).notices ?? []);
                    const seen = nightDigest({ file, keys, machine: machine.name(), pins });
                    if (seen !== '') {
                        await scoped.update(context, machine, { machinefile: file, same, seen });
                    }
                    return source.shared();
                },
            });
        });
    }

    // invariant: validation checks every file against the plan without executing any steps.
    async validate(context: Context, machine: Machine, input: ValidateInput): Promise<Validation> {
        return await validation(input.machinefile, this.#owners, {
            plan: async (file) => await this.#plan(context, machine, file, whole),
            read: async (file) => await this.#read(context, file),
        });
    }

    // invariant: a listing runs nothing and asks for no right: it reads the file the machine follows, and plans it to
    // say whether the machine matches it, and what its last night left; a plan refused is said, never a refusal. It
    // gives the keys of the file whose plan would change the machine beside it, each once in the plan's order.
    async listed(
        context: Context,
        machine: Machine,
    ): Promise<readonly [listing: Listing, changing: readonly string[]]> {
        const last = await lastFollowed(context, machine);
        if (last.file === '') {
            return [{ machine: machine.name(), files: [] }, []];
        }
        const nightly = await hourRead(
            async () => await this.#read(context, last.file),
            last.nightly,
        );
        const source = sourceOf(last.file);
        const head = { file: last.file, source, ...(await nightOf(context, machine, nightly)) };
        try {
            const [keys] = await this.#plan(context, machine, last.file, whole);
            const changing = [...new Set(flat(keys).map((one) => one.key))];
            const matches = changing.length === 0;
            return [{ machine: machine.name(), files: [{ ...head, matches }] }, changing];
        } catch (error) {
            const refused = errorOf(error).message;
            return [{ machine: machine.name(), files: [{ ...head, matches: false, refused }] }, []];
        }
    }

    // invariant: an explanation reads the file's chain and nothing else: no owner is asked and nothing runs, and a key
    // named that the chain does not give at the path named is `machinefile.no-key`.
    async explain(context: Context, machine: Machine, input: ExplainInput): Promise<Explained> {
        const file = await fileOf(context, machine, input.file);
        const resolved = await chainOf(this.#files, context, file, this.#owners);
        const values = valuesOf(resolved, input.key);
        if (input.key !== '' && values.length === 0) {
            throw noKey.of(input.key);
        }
        return { machine: machine.name(), file, values };
    }

    // invariant: what a machine declares under a key is read from the file it follows, and refused as a plan of it is;
    // a machine that follows none declares nothing, and a file that says nothing under the key gives no document.
    async declared(
        context: Context,
        machine: Machine,
        key: string,
        read: Pick<Owners, 'leafed'> = this.#owners,
    ): Promise<readonly [file: string, wanted: string, follows: boolean]> {
        const { file } = await lastFollowed(context, machine);
        if (file === '') {
            return ['', '', false];
        }
        const declared = await declaredOf(this.#files, context, file, read);
        return [file, declared.get(key) ?? '', true];
    }

    // invariant: the image phase of a file is carried out on a machine exactly as an apply of it is, its plan read and
    // run at once, since a build asks nothing: the same plan, its admin steps named to the same port of root and
    // authorized once, a step that fails stopping its key and refusing the whole.
    async bake(context: Context, machine: Machine, file: string): Promise<void> {
        const image = { machinefile: file, only: null, phase: 'image' };
        const { digest: seen } = await this.plan(context, machine, image);
        await this.apply(context, machine, { ...image, remove: '', seen });
    }

    // value: each key a file declares, its chain resolved, read with no machine in mind.
    async resolved(context: Context, file: string): Promise<Declared> {
        return await this.#read(context, file);
    }

    async #plan(
        context: Context,
        machine: Machine,
        file: string,
        asked: Asked,
    ): Promise<readonly [readonly Keyed[], ReturnType<typeof pinned>]> {
        const part = phaseOf(asked.phase);
        const pins = new Map<string, string>();
        const declared = await declaredOf(this.#files, context, file, { ...this.#owners, pins });
        const record = async (): Promise<Declared> => await recordOf(context, machine, file);
        const recorded = asked.remove ? await record() : undefined;
        const given = { declared, owners: this.#owners, part, record, recorded };
        return [await planned(context, machine, given), pinned(pins)];
    }

    async #read(context: Context, file: string): Promise<Declared> {
        return await declaredOf(this.#files, context, file, this.#owners);
    }

    // value: the keys of an update of a file with the steps that move its items, and the commits its chain read.
    async #moving(
        context: Context,
        machine: Machine,
        file: string,
    ): Promise<{ readonly keys: readonly Keyed[]; readonly pins: ReturnType<typeof pinned> }> {
        const pins = new Map<string, string>();
        const declared = await declaredOf(this.#files, context, file, { ...this.#owners, pins });
        const keys = await moves(context, machine, declared, this.#owners);
        return { keys, pins: pinned(pins) };
    }
}
