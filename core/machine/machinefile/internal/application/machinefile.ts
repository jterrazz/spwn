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
import { chainOf, declaredOf, pinned } from './chain.ts';
import type { Files } from './gateway/files.ts';
import type { Root } from './gateway/root.ts';
import { fileOf, followedOnly, keep, lastFollowed, recordOf, sourceOf } from './history.ts';
import { moves, nightDigest } from './moving.ts';
import { flagOf, hourFollowed, hourRead, updateAt, updateAtKey } from './night.ts';
import { night, nightOf, updateFailed } from './nightly.ts';
import { picked, requiredRows } from './picking.ts';
import { errorOf, flat, noticesOf, ownersOf, planned } from './planning.ts';
import type { Keyed, Owners } from './planning.ts';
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

    // invariant: a key is found by its name among the keys the program was given, and the brick's own `update-at`, which
    // the night reads, beside them; no other name is written in this brick.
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

    // invariant: what is applied is the plan a person was shown, in its order; a step that does not succeed stops the
    // steps of its key after it and the steps of every key that waits on it, and every other key's steps still run, so
    // an apply run again plans only what is left. Asked to remove, the plan also holds the steps each key's owner
    // answers to take back the items its record lists and the file no longer does, and the call is confirmed by the
    // machine's name alone. A machine that follows a file is given that file alone, and nothing is read of another. The
    // plan is read first, and runs only under the digest it was shown (`seenOf`). A plan with admin steps names them
    // all and asks for the rights once, before its first step: refused, no step runs. Its admin steps run through the
    // one port of root, and the rights are given back when it ends, however it ends.
    async apply(context: Context, machine: Machine, input: ApplyInput): Promise<Applied> {
        return await this.#acting.held(context, machine, 'an apply', async () => {
            const file = await followedOnly(context, machine, input.machinefile);
            const asked = { phase: input.phase, remove: input.remove === 'true' };
            const [all, pins] = await this.#plan(context, machine, file, asked);
            const pick = picked(all, input.only, this.#owners);
            requiredRows(pick);
            const selected = { file, ...pick, pins, remove: asked.remove };
            const read = seenOf(machine, selected, input.seen, 'plan');
            return await carry(context, {
                ...read,
                keep: async (stopped) => {
                    await keep(context, machine, { file, keys: read.keys, stopped });
                },
                machine,
                root: this.#root,
                waits: (key) => this.#owners.waits.get(key) ?? [],
            });
        });
    }

    // invariant: an update moves what the file lists as far as the file allows, and never writes the file: each key
    // whose owner moves its items (`Key.update`) is asked for the steps that move them, for the document the file gives
    // it now, and a key that moves nothing is left out. The steps are shown, confirmed by their digest and run exactly
    // as an apply's: a step that fails stops its key and what waits on it, and admin steps run through the one port of
    // root, asked once. What moved is said, step by step; the record of what was applied is an apply's alone, so an
    // update leaves it as it was. An update with nothing to move asks no word and answers that nothing moved.
    async update(context: Context, machine: Machine, input: UpdateInput): Promise<Applied> {
        return await this.#acting.held(context, machine, 'an update', async () => {
            const file = await followedOnly(context, machine, input.machinefile);
            const { keys, pins } = await this.#moving(context, machine, file);
            const read = seenOf(machine, { file, keys, pins }, input.seen, 'update');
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

    // invariant: a machine follows a file once the file reads as a document of keys this build owns; following it
    // applies nothing, runs nothing, and never writes the file: what is kept is its path, in the history of the
    // machine. The hour of the nightly update is kept beside the path: `--nightly` sets it, `--no-nightly` clears it,
    // and neither keeps the one the machine had; a file whose chain declares `update-at` refuses both, and the hour
    // answered is the one the night reads (`nightHour`), the file's own when it declares one.
    async follow(context: Context, machine: Machine, input: FollowInput): Promise<Following> {
        const last = await lastFollowed(context, machine);
        const flag = flagOf(input.nightly, input['no-nightly'] === 'true');
        const declared = await this.#read(context, input.machinefile);
        ordered([...declared.keys()], this.#owners.owned);
        const { answered, kept } = hourFollowed({
            declared: declared.get(updateAtKey),
            flag,
            last: last.nightly,
            nightly: input.nightly,
        });
        await remember(context, machine, follows, { file: input.machinefile, ...kept });
        return { machine: machine.name(), file: input.machinefile, was: last.file, ...answered };
    }

    // value: the night of a machine (`nightly.ts`), handed the hour, the update, the plan and the apply of its file.
    async nightly(context: Context, machine: Machine, at: Date): Promise<void> {
        await night(context, machine, at, {
            apply: async (seen) => {
                await this.apply(context, machine, {
                    machinefile: '',
                    only: null,
                    phase: '',
                    remove: '',
                    seen,
                });
            },
            hold: async (act) => await this.#acting.taken(context, machine, 'the night', act),
            hour: async (last) =>
                await hourRead(async () => await this.#read(context, last.file), last.nightly),
            plan: async () =>
                await this.plan(context, machine, { machinefile: '', only: null, phase: '' }),
            update: async (file, leave) => {
                const moving = await this.#moving(context, machine, file).catch(
                    (error: unknown) => {
                        if (context.signal.aborted) {
                            throw error;
                        }
                        leave([updateFailed(error)]);
                    },
                );
                if (moving === undefined) {
                    return;
                }
                const { keys, pins } = moving;
                leave(noticesOf(keys).notices ?? []);
                const seen = nightDigest({ file, keys, machine: machine.name(), pins });
                if (seen !== '') {
                    await this.update(context, machine, { machinefile: '', seen });
                }
            },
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

    // invariant: what a machine declares under a key is read from the file it follows, the last one it was made to
    // follow; a machine that follows none declares nothing, and a file it follows that is not there or is no document
    // of keys is refused, as a plan of it is. The document is empty when the file says nothing under the key.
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
