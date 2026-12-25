import { Witness, witnessed } from '../../../../engine/host/told.ts';
import type { Key } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { doing } from '../../../../kernel/confirmation/doing.ts';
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
import { chainOf, declaredOf, tracked } from './chain.ts';
import type { Files } from './gateway/files.ts';
import type { Root } from './gateway/root.ts';
import { fileOf, keep, lastFollowed, sourceOf } from './history.ts';
import { nightDigest } from './moving.ts';
import { flagOf, hourFollowed, hourRead, updateAt, updateAtKey } from './night.ts';
import { coming, night, nightOf } from './nightly.ts';
import type { Hour, Once } from './nightly.ts';
import { outsideOf } from './outside.ts';
import { tellPart } from './parting.ts';
import { picked } from './picking.ts';
import { noticesOf, ownersOf } from './planning.ts';
import type { Owners } from './planning.ts';
import { foreseeing, moved, movingKeys, planKeys, selected, whole } from './reading.ts';
import type { At, Foresees } from './reading.ts';
import { appliedByDay, followedAgain } from './reasons.ts';
import type { Tell } from './reasons.ts';
import { changingOf } from './rowed.ts';
import { associate, grant, wordOf } from './sharing.ts';
import { planDocument, rowOf, seenOf, valuesOf } from './shown.ts';
import { validation } from './validating.ts';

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
        const [all, pins, names] = await planKeys(context, this.#at(machine), file, asked);
        const pick = picked(all, input.only, this.#owners);
        const outside = await outsideOf(this.#files.real, file, names);
        return planDocument(machine, file, input.phase, { ...pick, outside, pins });
    }

    // invariant: check the whole selection and digest before authorizing any step.
    // Only completed keys advance their record.
    async apply(context: Context, machine: Machine, input: ApplyInput & Once): Promise<Applied> {
        return await this.#acting.held(context, machine, 'an apply', async () => {
            const witness = new Witness();
            const chosen = await selected(witnessed(context, witness), this.#at(machine), input);
            const read = seenOf(machine, chosen, input.seen, 'plan');
            tellPart(context, input, read.keys, witness);
            await input.same?.();
            const done = await carry(context, {
                ...read,
                copies: witness.usual(false),
                keep: async (stopped) => {
                    await keep(context, machine, { file: read.file, keys: read.keys, stopped });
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

    // invariant: an update runs reviewed moves under a separate digest and leaves the apply record alone.
    async update(context: Context, machine: Machine, input: Once & UpdateInput): Promise<Applied> {
        return await this.#acting.held(context, machine, 'an update', async () => {
            const witness = new Witness();
            const chosen = await moved(witnessed(context, witness), this.#at(machine), input);
            const read = seenOf(machine, chosen, input.seen, 'update');
            await input.same?.();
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

    // invariant: following a file of keys this build owns applies nothing, runs nothing and never writes the file: its
    // path is kept, its hour (`hourFollowed`), then the shared sources the night may apply (`associate`).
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
        const sources = source.shared() ? source.sources() : {};
        await associate(context, machine, { file, ...kept }, sources);
        await followedAgain(context, machine, { ...answered, same: file === last.file });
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
        const nightly = async (): Promise<void> => {
            await night(context, machine, at, {
                allow: async (file) => {
                    await grant(context, machine, file, source.sources());
                },
                apply: async (machinefile, same, seen) => {
                    const input = { ...every, machinefile, remove: '', same, seen };
                    return await scoped.apply(context, machine, input);
                },
                hour,
                plan: async (machinefile) =>
                    await scoped.plan(context, machine, { ...every, machinefile }),
                tell,
                update: async (file, same, leave) => {
                    const { keys, pins } = await movingKeys(context, scoped.#at(machine), file);
                    leave(noticesOf(keys).notices ?? []);
                    const seen = nightDigest({ file, keys, machine, pins });
                    if (seen !== '') {
                        await same();
                        const input = { machinefile: file, same, seen };
                        const { notices = [] } = await scoped.update(context, machine, input);
                        leave(notices);
                    }
                    return source.shared();
                },
                word: async (file) => await wordOf(context, machine, file, source.sources()),
            });
        };
        await this.#acting.taken(context, machine, 'the night', async () => {
            await doing(context, ['machinefile.apply', 'machinefile.update'], nightly);
        });
    }

    // invariant: validation checks every file against the plan without executing any steps.
    async validate(context: Context, machine: Machine, input: ValidateInput): Promise<Validation> {
        return await validation(input.machinefile, this.#owners, {
            plan: async (file) => await planKeys(context, this.#at(machine), file, whole),
            read: async (file) => await this.#read(context, file),
        });
    }

    // invariant: a listing reports plan refusals alongside the last night, without acting: a line that cannot be read is
    // said, and the keys beside it are read as a night reads them.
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
