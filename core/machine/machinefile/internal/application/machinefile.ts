import { createHash } from 'node:crypto';

import { historyOf, remember } from '../../../../extension/bind.ts';
import type { Key } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { strict } from '../../../../extension/strict.ts';
import { byBytes, keys as keysOf, marshal, marshalMap, Raw } from '../../../../kernel/call/json.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import {
    applies,
    changed,
    followed,
    follows,
    night as nightDocument,
    nights,
    present,
    project,
    record as recordDocument,
} from '../../contract/documents.ts';
import type {
    Applied,
    Diff,
    Explained,
    Following,
    Given,
    Listing,
    Plan,
    Refusal,
    Row,
    Step as Shown,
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
import {
    badFile,
    badNightly,
    followsAnother,
    followsNone,
    keyRefused,
    nightRefused,
    noFile,
    noKey,
    planChanged,
    unknownKey,
    unreadable,
    unseen,
} from '../../contract/modes.ts';
import { digested, ordered, phaseOf, resolve, told, under } from '../domain/machinefile.ts';
import type { Declared } from '../domain/machinefile.ts';
import { carry } from './carry.ts';
import type { Files } from './gateway/files.ts';
import type { Root } from './gateway/root.ts';
import { due, hourOf, rfc3339 } from './night.ts';
import { errorOf, flat, moves, ownersOf, planned, shown } from './planning.ts';
import type { Keyed, Owners } from './planning.ts';

// invariant: the digest names one plan: the first 8 bytes of the SHA-256 of the machine, the file and every step in
// its order, written as JSON, so two plans that differ in any word never share it.
export function digest(machine: string, file: string, steps: readonly Shown[]): string {
    return createHash('sha256')
        .update(digested(machine, file, steps))
        .digest('hex')
        .slice(0, 16);
}

type Followed = { readonly file: string; readonly nightly?: string };

// value: what an apply or an update shows, digests and runs: the file, its keys in the order of the plan, and the
// digest of the steps they hold.
type Read = {
    readonly digest: string;
    readonly file: string;
    readonly keys: readonly Keyed[];
    readonly said: readonly Shown[];
};

export class Machinefiles {
    readonly #files: Files;
    readonly #owners: Owners;
    readonly #root: Root | undefined;

    // invariant: a key is found by its name among the keys the program was given, and no name is written in this
    // brick.
    constructor(files: Files, keys: readonly Key[], root: Root | undefined) {
        this.#files = files;
        this.#owners = ownersOf(keys);
        this.#root = root;
    }

    async plan(context: Context, machine: Machine, input: FileInput): Promise<Plan> {
        const file = await this.#resolve(context, machine, input.machinefile);
        const keys = await this.#plan(context, machine, file, input.phase, false);
        const steps = shown(flat(keys));
        return {
            machine: machine.name(),
            file,
            steps,
            digest: digest(machine.name(), file, steps),
        };
    }

    // invariant: what is applied is the plan a person was shown, in its order; a step that does not succeed stops the
    // steps of its key after it and the steps of every key that waits on it, and every other key's steps still run, so
    // an apply run again plans only what is left. Asked to remove, the plan also holds the steps each key's owner
    // answers to take back the items its record lists and the file no longer does, and the call is confirmed by the
    // machine's name alone. A machine that follows a file is given that file alone, and nothing is read of another. The
    // plan is read first: an apply handed no digest runs nothing and shows that plan with its digest, and one handed a
    // digest runs the plan of that digest or nothing: a plan that changed since is refused before any step and before
    // the rights are asked, so the digest an apply answers is the digest it was shown. A plan with admin steps names
    // them all and asks for the rights once, before its first step: refused, no step runs. Its admin steps run through
    // the one port of root, and the rights are given back when it ends, however it ends.
    async apply(context: Context, machine: Machine, input: ApplyInput): Promise<Applied> {
        const file = await this.#another(context, machine, input.machinefile);
        const keys = await this.#plan(context, machine, file, input.phase, input.remove === 'true');
        const read = this.#seen(machine, file, keys, input.seen, 'plan');
        return await carry(context, {
            ...read,
            keep: async (stopped) => {
                await this.#keep(context, machine, file, keys, stopped);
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
        const file = await this.#another(context, machine, input.machinefile);
        const keys = await moves(context, machine, await this.#read(context, file), this.#owners);
        const read = this.#seen(machine, file, keys, input.seen, 'update');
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
        const file = await this.#resolve(context, machine, input.machinefile);
        const keys = await this.#plan(context, machine, file, '', false);
        const rows = keys.map((k): Row => {
            if (k.steps.length === 0) {
                return { key: k.key, state: present };
            }
            const steps = shown(k.steps.map((step) => ({ key: k.key, removes: false, step })));
            if (input.files !== 'true') {
                return { key: k.key, state: changed, steps };
            }
            const writes = k.steps.map((step) => {
                const [why] = step.unknown();
                const files = step.files();
                return {
                    does: step.does(),
                    ...(files.length > 0 ? { files } : {}),
                    ...(why === '' ? {} : { unknown: why }),
                };
            });
            return { key: k.key, state: changed, steps, writes };
        });
        return { machine: machine.name(), file, rows };
    }

    // invariant: a machine follows a file once the file reads as a document of keys this build owns; following it
    // applies nothing, runs nothing, and never writes the file: what is kept is its path, in the history of the
    // machine. The hour of the nightly update is kept beside the path: `--nightly` sets it, `--no-nightly` clears it,
    // and neither keeps the one the machine had.
    async follow(context: Context, machine: Machine, input: FollowInput): Promise<Following> {
        const last = await this.#last(context, machine);
        let nightly = last.nightly ?? '';
        if (input.nightly !== null && input['no-nightly'] === 'true') {
            throw badNightly.of(`--nightly ${input.nightly} --no-nightly`);
        }
        if (input.nightly !== null) {
            hourOf(input.nightly);
            nightly = input.nightly;
        } else if (input['no-nightly'] === 'true') {
            nightly = '';
        }
        const declared = await this.#read(context, input.machinefile);
        ordered([...declared.keys()], this.#owners.owned);
        const hour = nightly === '' ? {} : { nightly };
        await remember(context, machine, follows, { file: input.machinefile, ...hour });
        return { machine: machine.name(), file: input.machinefile, was: last.file, ...hour };
    }

    // invariant: the nightly update runs at a beat of the engine, so only while the engine runs: no program of its own
    // wakes for it. A machine that follows a file with an hour takes each night once (`due`), and the night is written
    // before anything runs, so a night that fails is not run again at the next beat. What it runs is the plan of the
    // file the machine follows, as `machinefile plan` answers it then, and nothing is taken back; a plan with an admin
    // step runs nothing at night, since nobody is there to give the rights.
    async nightly(context: Context, machine: Machine, at: Date): Promise<void> {
        const last = await this.#last(context, machine);
        if (last.file === '' || (last.nightly ?? '') === '') {
            return;
        }
        const hour = last.nightly ?? '';
        const kept = await historyOf(nightDocument, context, machine, nights);
        const { night, seen, taken } = due(hour, kept.at(-1), at);
        if (seen) {
            await remember(context, machine, nights, { hour, at: rfc3339(night) });
        }
        if (!taken) {
            return;
        }
        const plan = await this.plan(context, machine, { machinefile: '', phase: '' });
        if (plan.steps.length === 0) {
            return;
        }
        if (plan.steps.some((step) => step.root === true)) {
            throw nightRefused.of(`${plan.file} on ${machine.name()}`);
        }
        await this.apply(context, machine, {
            machinefile: '',
            phase: '',
            remove: '',
            seen: plan.digest,
        });
    }

    // invariant: a validation asks no owner to plan and runs nothing on any machine: each file is read below the
    // project's folder, and every key nothing owns, and every document its owner does not read, is said with what to
    // write instead. A file that cannot be read is one refusal, of the whole file.
    async validate(context: Context, _machine: Machine, input: ValidateInput): Promise<Validation> {
        const files = [];
        for (const file of input.machinefile.split(/\s+/u).filter((one) => one !== '')) {
            const refused: Refusal[] = [];
            let declared: Declared = new Map();
            try {
                declared = await this.#read(context, file);
            } catch (error) {
                const failure = held(error);
                refused.push({
                    place: '',
                    says: errorOf(failure ?? error).message,
                    write: failure?.mode.repair ?? badFile.repair,
                });
            }
            for (const key of [...declared.keys()].toSorted(byBytes)) {
                const owner = this.#owners.owner(key);
                const said =
                    owner === undefined ? undefined : owner.accepts?.(declared.get(key) ?? '');
                if (owner === undefined) {
                    refused.push({ place: key, says: unknownKey.when, write: unknownKey.repair });
                } else if (said !== undefined) {
                    refused.push({ place: key, says: said.message, write: keyRefused.repair });
                }
            }
            files.push({ file, refused });
        }
        return { valid: files.every((one) => one.refused.length === 0), files };
    }

    // invariant: a listing runs nothing and asks for no right: it reads the file the machine follows, and plans it to
    // say whether the machine matches it; a plan refused is said, never a refusal of the listing.
    async list(context: Context, machine: Machine): Promise<Listing> {
        const last = await this.#last(context, machine);
        if (last.file === '') {
            return { machine: machine.name(), files: [] };
        }
        const nightly = last.nightly ?? '';
        const head = { file: last.file, source: project, ...(nightly === '' ? {} : { nightly }) };
        try {
            const keys = await this.#plan(context, machine, last.file, '', false);
            return {
                machine: machine.name(),
                files: [{ ...head, matches: flat(keys).length === 0 }],
            };
        } catch (error) {
            return {
                machine: machine.name(),
                files: [{ ...head, matches: false, refused: errorOf(error).message }],
            };
        }
    }

    // invariant: an explanation reads the file's chain and nothing else: no owner is asked and nothing runs. Each key is
    // said with its document and the file that gives it, in the order of the names; a key named that the chain does
    // not declare is `machinefile.no-key`. A key named with a path below it (`plugins.git`) is said at that path alone,
    // with everything under it and the file that gives the key; a path its document does not hold is
    // `machinefile.no-key` too.
    async explain(context: Context, machine: Machine, input: ExplainInput): Promise<Explained> {
        const file = await this.#resolve(context, machine, input.file);
        const resolved = await this.#chain(context, file);
        const dot = input.key.indexOf('.');
        const [named, below] =
            dot === -1 ? [input.key, ''] : [input.key.slice(0, dot), input.key.slice(dot + 1)];
        const values = [];
        for (const key of [...resolved.keys()].toSorted(byBytes)) {
            const given = resolved.get(key) as Given;
            if (input.key === '' || (key === named && below === '')) {
                values.push({ key, value: new Raw(given.document), from: given.file });
            } else if (key === named) {
                const reached = under(given.document, below);
                if (reached !== undefined) {
                    values.push({ key: input.key, value: new Raw(reached), from: given.file });
                }
            }
        }
        if (input.key !== '' && values.length === 0) {
            throw noKey.of(input.key);
        }
        return { machine: machine.name(), file, values };
    }

    // invariant: a machine that stops following its file keeps everything it holds: nothing runs on it, nothing is
    // removed, and the file is not read.
    async unfollow(context: Context, machine: Machine): Promise<Following> {
        const was = (await this.#last(context, machine)).file;
        if (was !== '') {
            await remember(context, machine, follows, { file: '' });
        }
        return { machine: machine.name(), file: '', was };
    }

    // invariant: what a machine declares under a key is read from the file it follows, the last one it was made to
    // follow; a machine that follows none declares nothing, and a file it follows that is not there or is no document
    // of keys is refused, as a plan of it is. The document is empty when the file says nothing under the key.
    async declared(
        context: Context,
        machine: Machine,
        key: string,
    ): Promise<readonly [file: string, wanted: string, follows: boolean]> {
        const { file } = await this.#last(context, machine);
        if (file === '') {
            return ['', '', false];
        }
        const declared = await this.#read(context, file);
        return [file, declared.get(key) ?? '', true];
    }

    // invariant: the image phase of a file is carried out on a machine exactly as an apply of it is, its plan read and
    // run at once, since a build asks nothing: the same plan, its admin steps named to the same port of root and
    // authorized once, a step that fails stopping its key and refusing the whole.
    async bake(context: Context, machine: Machine, file: string): Promise<void> {
        const plan = await this.plan(context, machine, { machinefile: file, phase: 'image' });
        await this.apply(context, machine, {
            machinefile: file,
            phase: 'image',
            remove: '',
            seen: plan.digest,
        });
    }

    // value: each key a file declares, its chain resolved, read with no machine in mind.
    async resolved(context: Context, file: string): Promise<Declared> {
        return await this.#read(context, file);
    }

    #seen(
        machine: Machine,
        file: string,
        keys: readonly Keyed[],
        seen: null | string,
        what: 'plan' | 'update',
    ): Read {
        const said = shown(flat(keys));
        const named = digest(machine.name(), file, said);
        if (seen === null) {
            throw unseen.of(`${named}, the ${what} of ${file} on ${machine.name()}: ${told(said)}`);
        }
        if (seen !== named) {
            throw planChanged.of(seen);
        }
        return { digest: named, file, keys, said };
    }

    // invariant: a machine that follows a file is given that file alone: another named is refused before it is read.
    async #another(context: Context, machine: Machine, named: string): Promise<string> {
        const followedFile = (await this.#last(context, machine)).file;
        if (followedFile !== '' && named !== '' && named !== followedFile) {
            throw followsAnother.of(followedFile);
        }
        return await this.#resolve(context, machine, named);
    }

    // invariant: the file a machine follows is the last one remembered for it; none remembered, or the last one empty,
    // is none.
    async #last(context: Context, machine: Machine): Promise<Followed> {
        const kept = await historyOf(followed, context, machine, follows);
        return kept.at(-1) ?? { file: '' };
    }

    // invariant: a file named is the file read; none named is the file the machine follows, and a machine that follows
    // none is refused, never handed a file by a default name.
    async #resolve(context: Context, machine: Machine, named: string): Promise<string> {
        if (named !== '') {
            return named;
        }
        const { file } = await this.#last(context, machine);
        if (file === '') {
            throw followsNone.of(machine.name());
        }
        return file;
    }

    async #plan(
        context: Context,
        machine: Machine,
        file: string,
        phase: string,
        remove: boolean,
    ): Promise<readonly Keyed[]> {
        const part = phaseOf(phase);
        const declared = await this.#read(context, file);
        return await planned(context, machine, {
            declared,
            owners: this.#owners,
            part,
            recorded: remove ? await this.#record(context, machine, file) : undefined,
        });
    }

    // invariant: what a file declares is what its chain resolves to: each key from the file itself, or else from the
    // files it extends, as `resolve` rules. `extends` is the brick's own word, never a key handed to an owner.
    async #read(context: Context, file: string): Promise<Declared> {
        const resolved = await this.#chain(context, file);
        return new Map([...resolved].map(([key, given]) => [key, given.document]));
    }

    // invariant: a chain is read once per file, however many files of it extend that one, and each file below the
    // project's folder alone.
    async #chain(context: Context, file: string): Promise<ReadonlyMap<string, Given>> {
        const read = new Map<string, Promise<Declared>>();
        return await resolve(file, async (name) => {
            const kept = read.get(name) ?? this.#one(context, name);
            read.set(name, kept);
            return await kept;
        });
    }

    // invariant: a file is read below the project's folder alone: one the folder does not give is refused with the
    // door's reason, never read some other way.
    async #one(context: Context, file: string): Promise<Declared> {
        let found: readonly [ReadonlyMap<string, string>, boolean];
        try {
            found = await this.#files.read(context, file);
        } catch (error) {
            if (held(error)?.mode.code === unreadable.code) {
                throw error;
            }
            throw badFile.because(file, error);
        }
        const [declared, there] = found;
        if (!there) {
            throw noFile.of(file);
        }
        return declared;
    }

    // invariant: the record read for a file is the last one written for that file; another file's, or none, is empty.
    // Each key keeps its document as it was written.
    async #record(
        context: Context,
        machine: Machine,
        file: string,
    ): Promise<ReadonlyMap<string, string>> {
        const raw = (await machine.history(context, applies)).at(-1);
        if (raw === undefined || strict(raw, recordDocument).file !== file) {
            return new Map();
        }
        const kept = keysOf(raw)?.findLast((one) => one.key === 'keys')?.raw ?? 'null';
        return new Map((keysOf(kept) ?? []).map((one) => [one.key, one.raw]));
    }

    // invariant: a key whose planned steps all ran is recorded with the document it applied, or dropped from the
    // record when the file no longer holds it; a key with no step, or one whose step failed, keeps what the record said.
    async #keep(
        context: Context,
        machine: Machine,
        file: string,
        keys: readonly Keyed[],
        stopped: ReadonlySet<string>,
    ): Promise<void> {
        const record = new Map(await this.#record(context, machine, file));
        let moved = false;
        for (const k of keys) {
            if (k.steps.length + k.removes.length === 0 || stopped.has(k.key)) {
                continue;
            }
            moved = true;
            if (k.held) {
                record.set(k.key, k.wanted);
            } else {
                record.delete(k.key);
            }
        }
        if (!moved) {
            return;
        }
        await machine.remember(
            context,
            applies,
            marshal({ file, keys: new Raw(marshalMap(record)) }),
        );
    }
}
