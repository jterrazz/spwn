import { Witness, witnessed } from '../../../../engine/host/told.ts';
import { remember } from '../../../../extension/bind.ts';
import { validating } from '../../../../extension/filed.ts';
import type { Key } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type {
    Applied,
    Diff,
    Explained,
    Following,
    Listing,
    Plan,
    Validation,
} from '../../contract/documents.ts';
import { follows } from '../../contract/documents.ts';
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
import { ordered } from '../domain/machinefile.ts';
import type { Declared } from '../domain/machinefile.ts';
import { Acting } from './acting.ts';
import { carry } from './carry.ts';
import { chainOf, declaredOf } from './chain.ts';
import type { Files } from './gateway/files.ts';
import type { Root } from './gateway/root.ts';
import { fileOf, keep, lastFollowed, sourceOf, unfollowed } from './history.ts';
import { outsideOf } from './outside.ts';
import { tellPart } from './parting.ts';
import { picked } from './picking.ts';
import { ownersOf } from './planning.ts';
import type { Owners } from './planning.ts';
import { foreseeing, moved, planKeys, selected, whole } from './reading.ts';
import type { At, Foresees } from './reading.ts';
import { changingOf } from './rowed.ts';
import { planDocument, rowOf, seenOf, valuesOf } from './shown.ts';
import { validation } from './validating.ts';
import { withdrawn } from './withdrawing.ts';

export class Machinefiles {
    readonly #files: Files;
    readonly #owners: Owners;
    readonly #root: Root | undefined;
    readonly #acting = new Acting();

    constructor(files: Files, keys: readonly Key[], root: Root | undefined) {
        this.#files = files;
        this.#owners = ownersOf(keys);
        this.#root = root;
    }

    async plan(context: Context, machine: Machine, input: FileInput): Promise<Plan> {
        const file = await fileOf(context, machine, input.machinefile);
        const asked = { only: input.only, phase: input.phase, remove: false };
        const [all, pins, names] = await planKeys(context, this.#at(machine), file, asked);
        const pick = picked(all, input.only, this.#owners);
        const outside = await outsideOf(this.#files.real, file, names);
        return planDocument(machine, file, input.phase, { ...pick, outside, pins });
    }

    // invariant: check the whole selection and digest before authorizing any step.
    // Only completed keys advance their record.
    async apply(context: Context, machine: Machine, input: ApplyInput): Promise<Applied> {
        return await this.#acting.held(machine, 'an apply', async () => {
            const witness = new Witness();
            const chosen = await selected(witnessed(context, witness), this.#at(machine), input);
            const read = seenOf(machine, chosen, input.seen, 'plan');
            tellPart(context, input, read.keys, witness);
            return await carry(context, {
                ...read,
                copies: witness.usual(false),
                keep: async (stopped) => {
                    await keep(context, machine, { file: read.file, keys: read.keys, stopped });
                },
                machine,
                root: this.#root,
                waits: (key) => this.#owners.waits.get(key) ?? [],
            });
        });
    }

    // invariant: an update runs reviewed moves under a separate digest and leaves the apply record alone.
    async update(context: Context, machine: Machine, input: UpdateInput): Promise<Applied> {
        return await this.#acting.held(machine, 'an update', async () => {
            const witness = new Witness();
            const chosen = await moved(witnessed(context, witness), this.#at(machine), input);
            const read = seenOf(machine, chosen, input.seen, 'update');
            return await carry(context, {
                ...read,
                copies: witness.usual(false),
                keep: undefined,
                machine,
                root: this.#root,
                waits: (key) => this.#owners.waits.get(key) ?? [],
            });
        });
    }

    // invariant: file diffs include recorded removals but execute nothing.
    async diff(context: Context, machine: Machine, input: DiffInput): Promise<Diff> {
        const file = await fileOf(context, machine, input.machinefile);
        const [keys] = await planKeys(context, this.#at(machine), file, {
            phase: '',
            remove: input.files === 'true',
        });
        const rows = keys.map((k) => rowOf(k, input.files === 'true'));
        return { machine: machine.name(), file, rows };
    }

    // invariant: following a file of keys this build owns applies nothing, runs nothing and never writes the file: only
    // its path is kept.
    async follow(context: Context, machine: Machine, input: FollowInput): Promise<Following> {
        const [last, file] = [await lastFollowed(context, machine), input.machinefile];
        const declared = await declaredOf(this.#files, context, file, this.#owners);
        ordered([...declared.keys()], this.#owners.owned);
        await remember(context, machine, follows, { file });
        return { machine: machine.name(), file, was: last.file };
    }

    // invariant: what the file gave the machine is withdrawn before it is left, so no machine keeps a right no file says.
    async unfollow(context: Context, machine: Machine): Promise<Following> {
        return await this.#acting.held(machine, 'an unfollow', async () => {
            await withdrawn(context, machine, this.#owners.keys);
            return await unfollowed(context, machine);
        });
    }

    // invariant: validation checks every file against the plan without executing any steps.
    async validate(context: Context, machine: Machine, input: ValidateInput): Promise<Validation> {
        return await validation(input.machinefile, this.#owners, {
            plan: async (file) =>
                await planKeys(validating(context), this.#at(machine), file, whole),
            read: async (file) => await this.#read(context, file),
        });
    }

    // invariant: a listing reports plan refusals without acting: a line that cannot be read is said, and the keys beside
    // it are read all the same.
    async listed(
        context: Context,
        machine: Machine,
    ): Promise<readonly [listing: Listing, changing: readonly string[]]> {
        const last = await lastFollowed(context, machine);
        if (last.file === '') {
            return [{ machine: machine.name(), files: [] }, []];
        }
        const head = { file: last.file, source: sourceOf(last.file) };
        const read = await changingOf(context, async (asked) => {
            const [keys] = await planKeys(asked, this.#at(machine), last.file, whole);
            return keys;
        });
        const { changing, ...said } = read;
        const matches = read.refused === undefined && changing.length === 0;
        return [{ machine: machine.name(), files: [{ ...head, matches, ...said }] }, changing];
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

    foreseeing(machine: Machine): Foresees {
        return foreseeing(this.#at(machine));
    }

    // invariant: baking applies the image phase under the digest of that phase.
    async bake(context: Context, machine: Machine, file: string): Promise<void> {
        const image = { machinefile: file, only: null, phase: 'image' };
        const { digest: seen } = await this.plan(context, machine, image);
        await this.apply(context, machine, { ...image, remove: '', seen });
    }

    // value: each key a file declares, its chain resolved, read with no machine in mind.
    async resolved(context: Context, file: string): Promise<Declared> {
        return await this.#read(context, file);
    }

    #at(machine: Machine): At {
        return { files: this.#files, machine, owners: this.#owners };
    }

    async #read(context: Context, file: string): Promise<Declared> {
        return await declaredOf(this.#files, context, file, this.#owners);
    }
}
