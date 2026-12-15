import { remember } from '../../../../extension/bind.ts';
import type { Key } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { byBytes } from '../../../../kernel/call/json.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { follows } from '../../contract/documents.ts';
import type {
    Applied,
    Diff,
    Explained,
    Following,
    Listing,
    Plan,
    Refusal,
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
import { badFile, invalid, keyRefused, noKey, unknownKey } from '../../contract/modes.ts';
import { ordered, phaseOf } from '../domain/machinefile.ts';
import type { Declared } from '../domain/machinefile.ts';
import { carry } from './carry.ts';
import { chainOf, declaredOf, pinned } from './chain.ts';
import type { Files } from './gateway/files.ts';
import type { Root } from './gateway/root.ts';
import { fileOf, followedOnly, keep, lastFollowed, recordOf, sourceOf } from './history.ts';
import { moves, nightDigest } from './moving.ts';
import { flagOf, hourFollowed, hourRead, updateAt, updateAtKey } from './night.ts';
import { night, nightOf } from './nightly.ts';
import { errorOf, flat, noticesOf, ownersOf, planned, shown } from './planning.ts';
import type { Keyed, Owners } from './planning.ts';
import { digest, rowOf, seenOf, valuesOf } from './shown.ts';

// value: what a plan is asked for beside its file: the phase of the machine's life, and whether it also takes back.
type Asked = { readonly phase: string; readonly remove: boolean };

export class Machinefiles {
    readonly #files: Files;
    readonly #owners: Owners;
    readonly #root: Root | undefined;

    // invariant: a key is found by its name among the keys the program was given, and the brick's own `update-at`, which
    // the night reads, beside them; no other name is written in this brick.
    constructor(files: Files, keys: readonly Key[], root: Root | undefined) {
        this.#files = files;
        this.#owners = ownersOf([...keys, ...updateAt(keys)]);
        this.#root = root;
    }

    async plan(context: Context, machine: Machine, input: FileInput): Promise<Plan> {
        const file = await fileOf(context, machine, input.machinefile);
        const [keys, pins] = await this.#plan(context, machine, file, {
            phase: input.phase,
            remove: false,
        });
        return {
            machine: machine.name(),
            file,
            steps: shown(flat(keys)),
            digest: digest({ machine: machine.name(), file }, flat(keys), 'plan', pins),
            ...noticesOf(keys),
        };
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
        const file = await followedOnly(context, machine, input.machinefile);
        const asked = { phase: input.phase, remove: input.remove === 'true' };
        const [keys, pins] = await this.#plan(context, machine, file, asked);
        const read = seenOf(machine, { file, keys, pins }, input.seen, 'plan');
        return await carry(context, {
            ...read,
            keep: async (stopped) => {
                await keep(context, machine, { file, keys, stopped });
            },
            machine,
            root: this.#root,
            waits: (key) => this.#owners.waits.get(key) ?? [],
        });
    }

    // invariant: an update moves what the file lists as far as the file allows, and never writes the file: each key
    // whose owner moves its items (`Key.update`) is asked for the steps that move them, for the document the file gives
    // it now, and a key that moves nothing is left out. The steps are shown, confirmed by their digest and run exactly
    // as an apply's: a step that fails stops its key and what waits on it, and admin steps run through the one port of
    // root, asked once. What moved is said, step by step; the record of what was applied is an apply's alone, so an
    // update leaves it as it was.
    async update(context: Context, machine: Machine, input: UpdateInput): Promise<Applied> {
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
                    phase: '',
                    remove: '',
                    seen,
                });
            },
            hour: async (last) =>
                await hourRead(async () => await this.#read(context, last.file), last.nightly),
            plan: async () => await this.plan(context, machine, { machinefile: '', phase: '' }),
            update: async (file, leave) => {
                const { keys, pins } = await this.#moving(context, machine, file);
                leave(noticesOf(keys).notices ?? []);
                const seen = nightDigest({ file, keys, machine: machine.name(), pins });
                if (seen !== '') {
                    await this.update(context, machine, { machinefile: '', seen });
                }
            },
        });
    }

    // invariant: a validation runs nothing on any machine: each file is read where its word says, the project or the
    // Library, and every key nothing owns, and every document its owner does not read, is said with what to write
    // instead. A file that cannot be read is one refusal, of the whole file. A file every owner reads is then planned
    // on the machine asked, as a plan reads it, and a key its owner refuses there is said too, so a file a validation
    // passes is one a plan passes (E2E-FIX-A #10); a plan refused for another reason than a key is no word on the file.
    // A validation that refuses any file is refused, `machinefile.invalid`, its refusals said in its subject.
    async validate(context: Context, machine: Machine, input: ValidateInput): Promise<Validation> {
        const files = [];
        for (const file of input.machinefile.split(/\s+/u).filter((one) => one !== '')) {
            const refused: Refusal[] = [];
            let declared: Declared = new Map();
            try {
                declared = await this.#read(context, file);
            } catch (error) {
                const failure = held(error);
                const says = errorOf(failure ?? error).message;
                refused.push({ place: '', says, write: failure?.mode.repair ?? badFile.repair });
            }
            for (const key of [...declared.keys()].toSorted(byBytes)) {
                const owner = this.#owners.owner(key);
                const said = owner?.accepts?.(declared.get(key) ?? '');
                if (owner === undefined) {
                    refused.push({ place: key, says: unknownKey.when, write: unknownKey.repair });
                } else if (said !== undefined) {
                    refused.push({ place: key, says: said.message, write: keyRefused.repair });
                }
            }
            if (refused.length === 0 && declared.size > 0) {
                refused.push(...(await this.#planRefused(context, machine, file)));
            }
            files.push({ file, refused });
        }
        const said = files.flatMap((one) =>
            one.refused.map((no) => `${one.file}${no.place === '' ? '' : `: ${no.place}`}: ${no.says}`),
        );
        if (said.length > 0) {
            throw invalid.of(said.join('; '));
        }
        return { valid: true, files };
    }

    // value: the refusal of the key whose owner refuses a plan of the file on the machine; none when it plans, or when
    // the plan is refused for something else than a key.
    async #planRefused(context: Context, machine: Machine, file: string): Promise<readonly Refusal[]> {
        try {
            await this.#plan(context, machine, file, { phase: '', remove: false });
            return [];
        } catch (error) {
            const failure = held(error);
            if (failure?.mode.code !== keyRefused.code) {
                return [];
            }
            const cause = failure.message.slice(failure.message.indexOf(failure.subject) + failure.subject.length);
            return [{ place: failure.subject, says: cause.replace(/^:\s*/u, ''), write: keyRefused.repair }];
        }
    }

    // invariant: a listing runs nothing and asks for no right: it reads the file the machine follows, and plans it to
    // say whether the machine matches it, and what its last night left; a plan refused is said, never a refusal.
    async list(context: Context, machine: Machine): Promise<Listing> {
        const [listing] = await this.listed(context, machine);
        return listing;
    }

    // value: the listing, with the keys of the file whose plan would change the machine, each once in the plan's order.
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
            const [keys] = await this.#plan(context, machine, last.file, {
                phase: '',
                remove: false,
            });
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
        const plan = await this.plan(context, machine, { machinefile: file, phase: 'image' });
        const seen = plan.digest;
        await this.apply(context, machine, { machinefile: file, phase: 'image', remove: '', seen });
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
