import { createHash } from 'node:crypto';

import { noMachine } from '../../../../engine/host/host.ts';
import { Witness, witnessed } from '../../../../engine/host/told.ts';
import type { Key } from '../../../../extension/key.ts';
import type { Machine, Traits } from '../../../../extension/machine.ts';
import { marshal } from '../../../../kernel/call/json.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { applies, nights } from '../../contract/documents.ts';
import type { Plan } from '../../contract/documents.ts';
import { keyRefused, noTarget } from '../../contract/modes.ts';
import { chosen } from '../../contract/preview.ts';
import type {
    Coverage,
    CoveredInput,
    Preview,
    PreviewInput,
    Target,
    Unknown,
} from '../../contract/preview.ts';
import { moved, uncovered, unreadOf, unsaid } from '../domain/covering.ts';
import type { Held } from '../domain/covering.ts';
import { phaseOf } from '../domain/machinefile.ts';
import type { Declared } from '../domain/machinefile.ts';
import { chainOf, declaredOf, pinned } from './chain.ts';
import type { Files } from './gateway/files.ts';
import type { Foresee } from './gateway/foresee.ts';
import { fileOf, lastFollowed, recordOf } from './history.ts';
import { updateAt } from './night.ts';
import { flat, noticesOf, ownersOf, planned, shown, summed } from './planning.ts';
import type { Keyed, Owners } from './planning.ts';
import { lasting } from './presses.ts';
import type { Press, Presses, Shown } from './presses.ts';
import { planDocument, valuesOf } from './shown.ts';
import { archOf, elsewhere, systems, unspoken } from './targets.ts';

// value: whether a key was refused because it plans on the machine alone, somewhere down its reasons.
function machineOnly(error: unknown): boolean {
    let cause: unknown = error;
    for (let deep = 0; deep < 8; deep += 1) {
        const failure = held(cause);
        if (failure === undefined) {
            return false;
        }
        if (failure.mode.code === noMachine.code) {
            return true;
        }
        cause = failure.unwrap();
    }
    return false;
}

function stepsOf(keys: readonly Keyed[], witness: Witness): readonly Held[] {
    const steps = flat(keys);
    return summed(steps).map((sum, index) => {
        const step = steps[index]?.step;
        const asked = step === undefined ? undefined : witness.asked(step);
        return asked === undefined ? sum : { ...sum, asked };
    });
}

// value: what a preview needs beside its files and keys, and the memory its presses live in.
export type Seer = Foresee & { readonly presses: Presses };

export class Foreseeing {
    readonly #files: Files;
    readonly #owners: Owners;
    readonly #seer: Seer;

    constructor(files: Files, keys: readonly Key[], seer: Seer) {
        this.#files = files;
        this.#owners = ownersOf([...keys, ...updateAt(keys)]);
        this.#seer = seer;
    }

    // invariant: a preview is the plan itself, read by the same owners in the same order on a guest that does not
    // exist: no machine is made, started or asked, and nothing runs. A key that can only be planned on the machine is
    // left out and named; any other refusal of a key refuses the preview, as it would the plan.
    async preview(context: Context, input: PreviewInput): Promise<Preview> {
        const [read, kept] = await this.#read(context, input);
        this.#seer.presses.show(read.digest, kept);
        return read;
    }

    // invariant: whether a create may be tied to a preview: this engine showed it, of that file, and read again now it
    // is the same to the byte. Reading it again shows nothing, so no digest nobody read is ever one that was shown.
    async stands(context: Context, file: string, digest: string): Promise<boolean> {
        const kept = this.#seer.presses.shown(digest);
        if (kept?.file !== file) {
            return false;
        }
        const [read] = await this.#read(context, kept.input);
        return read.digest === digest;
    }

    async #read(
        context: Context,
        input: PreviewInput,
    ): Promise<readonly [read: Preview, kept: Shown]> {
        const traits = systems.get(input.system);
        if (traits === undefined) {
            throw noTarget.of(input.system);
        }
        const file = input.machinefile;
        const target: Target = {
            system: traits.system,
            ...(traits.distro === '' ? {} : { distro: traits.distro }),
            ...(input.release === '' ? {} : { release: input.release }),
            ...(input.arch === '' ? {} : { arch: archOf(input.arch) }),
        };
        const facts = { ...traits, arch: input.arch, version: input.release };
        const witness = new Witness();
        const telling = witnessed(context, witness);
        const resolved = await chainOf(this.#files, telling, file, this.#owners);
        const declared = new Map([...resolved].map(([key, given]) => [key, given.document]));
        const { keys, unknown } = await this.#foreseen(telling, declared, facts);
        const { unchosen } = this.#seer;
        const says = (version: string | undefined): string =>
            version === undefined || version === unchosen ? chosen : version;
        const plugins = witness.plugins().map((one) => ({
            ...one,
            packages: one.packages.map((each) => ({
                name: each.name,
                version: says(each.version),
            })),
        }));
        const told = {
            file,
            target,
            sources: witness.sources(),
            plugins,
            steps: shown(flat(keys)),
            values: valuesOf(resolved, ''),
            unknown: [...unspoken(target, plugins), ...unknown],
            ...noticesOf(keys),
        };
        const coverable = unreadOf(told.unknown).length === 0;
        const steps = stepsOf(keys, witness);
        const digest = createHash('sha256')
            .update(marshal({ ...told, held: steps }))
            .digest('hex');
        const { notices = [], sources } = told;
        const kept = { file, input, notices, sources, steps, target, unknown: told.unknown };
        return [{ ...told, coverable, digest }, kept];
    }

    // invariant: the plan answered is the one `machinefile plan` answers, read by the same functions, so its digest is
    // the one an apply runs under. It is covered only on the machine the previewed create made, which followed the
    // previewed file then, while nothing was applied to it since, when it is the system previewed, every source read is
    // the one the preview read, and no step nor notice is outside the preview, which left none unread. Reading it
    // changes nothing and may be asked again.
    async covered(context: Context, handle: Machine, input: CoveredInput): Promise<Coverage> {
        const { press: word, preview } = input;
        // invariant: what the machine says it is, is asked first, so this plan and each later one is read of the same
        // facts; one that cannot answer says none, and is covered by no preview that names them.
        const facts = await this.#seer.told(context, handle.name());
        const machine: Machine = { ...handle, facts: () => facts };
        const file = await fileOf(context, machine, '');
        const witness = new Witness();
        const [keys, plan] = await this.#plan(witnessed(context, witness), machine, file);
        const seen = this.#seer.presses.shown(preview);
        const pressed = await this.#pressed(context, machine, { file, preview, word });
        if (seen === undefined) {
            const differences = [
                'this engine showed no preview of that digest: read the preview again',
                ...pressed,
            ];
            return {
                machine: machine.name(),
                preview,
                covered: false,
                differences,
                absent: [],
                plan,
            };
        }
        const { absent, strange } = uncovered(
            seen.steps,
            stepsOf(keys, witness),
            this.#seer.unchosen,
        );
        const differences = [
            ...pressed,
            ...elsewhere(seen, file, facts),
            ...moved(seen.sources, witness.sources()),
            ...strange,
            ...unsaid(seen, plan.notices ?? []),
        ];
        const covered = differences.length === 0;
        return { machine: machine.name(), preview, covered, differences, absent, plan };
    }

    async #foreseen(
        context: Context,
        declared: Declared,
        facts: Traits,
    ): Promise<{ readonly keys: readonly Keyed[]; readonly unknown: readonly Unknown[] }> {
        const left = new Map(declared);
        const unknown: Unknown[] = [];
        for (;;) {
            const { machine, unanswered } = this.#seer.blank(facts);
            const told = (): readonly Unknown[] => [
                ...unknown,
                ...unanswered().map((one) => ({ key: '', ...one })),
            ];
            try {
                const keys = await planned(context, machine, {
                    declared: left,
                    owners: this.#owners,
                    part: phaseOf(''),
                    record: async () => await Promise.resolve(new Map<string, string>()),
                    recorded: undefined,
                });
                return { keys, unknown: told() };
            } catch (error) {
                const failure = held(error);
                const key = failure?.subject ?? '';
                if (
                    failure?.mode.code !== keyRefused.code ||
                    !left.has(key) ||
                    !machineOnly(error)
                ) {
                    throw error;
                }
                left.delete(key);
                unknown.push({
                    key,
                    kind: 'key',
                    says: 'what this key does is planned on the machine itself, once it exists',
                });
            }
        }
    }

    async #plan(
        context: Context,
        machine: Machine,
        file: string,
    ): Promise<readonly [readonly Keyed[], Plan]> {
        const pins = new Map<string, string>();
        const declared = await declaredOf(this.#files, context, file, { ...this.#owners, pins });
        const keys = await planned(context, machine, {
            declared,
            owners: this.#owners,
            part: phaseOf(''),
            record: async () => await recordOf(context, machine, file),
            recorded: undefined,
        });
        return [keys, planDocument(machine.name(), file, '', { keys, pins: pinned(pins) })];
    }

    async #pressed(
        context: Context,
        machine: Machine,
        of: Pick<Press, 'file' | 'preview' | 'word'>,
    ): Promise<readonly string[]> {
        const name = machine.name();
        const { creation, now, presses } = this.#seer;
        const press = presses.of(name);
        if (press === undefined || press.creation !== (await creation(context, name))) {
            return [
                `${name} is not a machine this engine just created with a preview and left as it was made`,
            ];
        }
        const followed = await lastFollowed(context, machine);
        const applied = await machine.history(context, applies);
        const slept = await machine.history(context, nights);
        return [
            ...(press.preview === of.preview ? [] : [`${name} was created with another preview`]),
            ...(press.word === of.word ? [] : [`${name} was created by another press`]),
            ...(press.file === of.file && followed.file === of.file
                ? []
                : [`${name} was created to follow ${press.file}, not ${of.file}`]),
            ...(now().getTime() - press.made <= lasting
                ? []
                : [`${name} was created more than an hour ago`]),
            ...(applied.length + slept.length === 0
                ? []
                : [`something was already applied to ${name}`]),
        ];
    }
}
