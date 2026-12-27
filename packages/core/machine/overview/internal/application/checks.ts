import type { Finding } from '../../../../extension/concepts.ts';
import { thisMac } from '../../../../extension/machine.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { strict } from '../../../../extension/strict.ts';
import { byBytes } from '../../../../kernel/call/json.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../kernel/schema/schema.ts';
import { kept } from '../../../../kernel/secret/screen.ts';
import { pasted } from '../../../../kernel/step/pasted.ts';
import type { Check } from '../../../../plugin/manifest.ts';
import { observedSettings } from '../../contract/manual.ts';
import { check, item, needsALook, unknown, verdictOf } from '../../contract/rows.ts';
import type { Judged, Row } from '../../contract/rows.ts';
import { rowOf } from '../domain/item.ts';
import { askedOf, firewall, givenBy, judge, refusalOf } from './check.ts';
import { filledFor } from './fixing.ts';
import type { Declared, Giver, Givers, Items, Needing, Shelf } from './gateway/checks.ts';
import { used } from './reads/disk.ts';
import { disk, manual } from './reads/manual.ts';
import type { Answered } from './reads/reading.ts';
import { readTool } from './reads/tool.ts';

// value: the key of a Machinefile this brick owns: the value each check is expected to read, by the check's name.
export const checksKey = 'checks';

// value: a document of `checks:`, the value expected of each check by its name, each a text.
export const expectedDocument = wire.map(wire.text());

async function wantedOf(
    declared: Declared,
    context: Context,
    machine: string,
    only?: string,
): Promise<Map<string, string>> {
    const [, raw] = await declared(context, machine, checksKey, true);
    const checks = raw === '' || raw === 'null' ? {} : strict(raw, expectedDocument);
    const wanted = new Map(
        Object.entries(checks).filter(([name]) => only === undefined || name === only),
    );
    const names = observedSettings.filter((name) => only === undefined || name === only);
    if (names.length > 0) {
        const [, settings] = await declared(context, machine, 'settings');
        const effective =
            settings === '' || settings === 'null' ? {} : strict(settings, wire.map(wire.any()));
        for (const name of names) {
            wanted.delete(name);
            const value = effective[name];
            if (typeof value === 'string') {
                wanted.set(name, value);
            }
        }
    }
    return wanted;
}

// value: what the brick reads a machine through: what its file declares, the checks the Library's plugins give, what
// the plugin brick knows of its apps, and the time; each left out reads nothing of its kind.
export type Given = {
    readonly host?:
        | ((context: Context, machine: string) => Promise<Machine | undefined>)
        | undefined;
    readonly declared?: Declared | undefined;
    readonly shelf?: Shelf | undefined;
    readonly items?: Items | undefined;
    readonly needing?: Needing | undefined;
    readonly clock: () => Date;
};

// value: what a machine answers each read of a check, run as the user, in the order the check asks them.
async function answersOf(
    context: Context,
    machine: Machine,
    given: Check,
): Promise<readonly Answered[]> {
    if (given.read !== undefined) {
        return [await readTool(context, machine, given.read)];
    }
    const answers: Answered[] = [];
    for (const words of askedOf(given)?.asks ?? []) {
        answers.push(await machine.run(context, ...words));
    }
    return answers;
}

// value: why a read failed, in the words it failed with, screened of any secret a tool wrote into them.
function said(thrown: unknown): string {
    return kept(thrown instanceof Error ? thrown.message : String(thrown));
}

// value: the acts that change what a check reads on their machine, and no other check: a sign-in and a sign-out change
// one that says who is signed in, as a list that found another state does, and what frees the disk the one of its room.
const signing = ['accounts.list', 'accounts.sign-in', 'accounts.sign-out'];
const freeing = ['storage.erase', 'storage.free', 'storage.move'];
// value: a look at a machine beside its file, which reads what every check of it does: one that found it otherwise has
// them read again, so the page, the needs and the checks count the same.
const looking = 'machinefile.list';
export const settling: readonly string[] = [...signing, ...freeing, looking];

// value: the acts since the rows of a machine were last read, and those rows.
export type Since = { readonly acts: readonly string[]; readonly rows: readonly Row[] };

function settles(acts: readonly string[], givers: readonly Giver[]): boolean {
    if (acts.includes(looking)) {
        return true;
    }
    return givers.some(
        ({ check: { name, 'sign-in': signin } }) =>
            (signin !== undefined && acts.some((act) => signing.includes(act))) ||
            (name === used && acts.some((act) => freeing.includes(act))),
    );
}

// value: the row last read of a check, when its file still expects the same value of it and none of the acts since may
// have changed it; none when it is to be read, as one whose plugin cannot be read is, which says so in its own row.
async function standing(
    since: Since | undefined,
    [name, want]: readonly [string, string],
    scan: Promise<Givers> | undefined,
): Promise<Row | undefined> {
    const last = since?.rows.find((row) => row.item === name && row.want === want);
    if (since === undefined || last === undefined) {
        return undefined;
    }
    try {
        const givers = await scan;
        return settles(since.acts, givers?.(name) ?? []) ? undefined : last;
    } catch {
        return undefined;
    }
}

function builtIn(name: string): Check | undefined {
    return name === firewall.name ? firewall : manual.get(name);
}

function isHost(machine: Machine): boolean {
    return machine.name() === thisMac && machine.facts().role === 'host' && !machine.guest();
}

export class Judging {
    readonly #given: Given;

    constructor(given: Given) {
        this.#given = given;
    }

    // invariant: a file expects only what can be read: a check no plugin of the Library gives, one two plugins give,
    // one whose read is not this build's or the carried store's (`givenBy`), one nothing reads, and a value its check
    // never answers each refuse the key before any plan is shown. With no reader of the Library
    // nothing is refused here, and each such check reads `unknown`.
    async expected(wanted: Readonly<Record<string, string>>): Promise<void> {
        const { shelf } = this.#given;
        if (shelf === undefined || Object.keys(wanted).length === 0) {
            return;
        }
        const givers = await shelf.scan();
        for (const name of Object.keys(wanted).toSorted(byBytes)) {
            const given = name === disk ? manual.get(name) : givenBy(name, givers(name));
            const refused = refusalOf(name, wanted[name] ?? '', given);
            if (refused !== '') {
                throw new TypeError(refused);
            }
        }
    }

    async #target(context: Context, machine: Machine, name: string): Promise<Machine | undefined> {
        if (name !== disk || isHost(machine)) {
            return machine;
        }
        const host = await this.#given.host?.(context, machine.name());
        return host !== undefined && isHost(host) ? host : undefined;
    }

    async #check(
        context: Context,
        machine: Machine,
        [name, want]: readonly [string, string],
        scan: Promise<Givers> | undefined,
    ): Promise<Row> {
        const head = { item: name, kind: check, state: unknown, want };
        try {
            const given = builtIn(name) ?? givenBy(name, (await scan)?.(name) ?? []);
            const refused = refusalOf(name, want, given);
            if (given === undefined || refused !== '') {
                return { ...head, why: refused };
            }
            const target = await this.#target(context, machine, name);
            if (target === undefined) {
                return {
                    ...head,
                    why: 'FileVault must be checked on the host. Connect the host to verify disk encryption.',
                };
            }
            const answers = await answersOf(context, target, given);
            const row = judge(given, want, answers, this.#given.clock());
            // invariant: a check that names its read is the store's (`givenBy`), whose words Spwn fills.
            return row.fix === undefined || given.read === undefined
                ? row
                : { ...row, fix: await filledFor(context, machine, this.#given.needing, row.fix) };
        } catch (error) {
            return {
                ...head,
                why:
                    name === disk
                        ? `FileVault could not be read on the host: ${said(error)}`
                        : `it could not be read: ${said(error)}`,
            };
        }
    }

    // value: the rows of the checks a file expects, each one read, or the one last read when it stands.
    async checks(
        context: Context,
        machine: Machine,
        { only, since }: { readonly only?: string; readonly since?: Since | undefined } = {},
    ): Promise<readonly Row[]> {
        const { declared } = this.#given;
        if (declared === undefined) {
            return [];
        }
        const wanted = await wantedOf(declared, context, machine.name(), only);
        const rows: Row[] = [];
        const names = [...wanted.keys()].toSorted(byBytes);
        let scan: Promise<Givers> | undefined;
        for (const name of names) {
            if (builtIn(name) === undefined) {
                scan ??= this.#given.shelf?.scan();
            }
            const want = wanted.get(name) ?? '';
            const last = await standing(since, [name, want], scan);
            rows.push(last ?? (await this.#check(context, machine, [name, want], scan)));
        }
        return rows;
    }

    async #items(context: Context, machine: Machine): Promise<readonly Row[]> {
        const { items } = this.#given;
        if (items === undefined) {
            return [];
        }
        try {
            const read = await items(context, machine);
            // value: how a command names this machine; This Mac is where its commands run already.
            const on = machine.name() === thisMac ? '' : ` --on ${pasted(machine.name())}`;
            return read.map((one) => rowOf(one, on));
        } catch (error) {
            return [{ item: 'plugins', kind: item, state: unknown, why: said(error) }];
        }
    }

    // invariant: a read runs reads alone, as the user, and changes nothing: one row per app the file names or Spwn
    // installed, then one per check the file expects, by name, and the verdict that counts them. What cannot be read
    // is a row that says so, never a refusal of the read: an app's facts refused are one `unknown` row for them all, a
    // check whose program could not run is its own. A read of one check by its name (`only`) runs its words alone and
    // answers its row alone, none when the file expects no such check, so a brick that keeps rows replaces that one.
    async read(context: Context, machine: Machine, only?: string): Promise<Judged> {
        const rows =
            only === undefined
                ? [
                      ...(await this.#items(context, machine)),
                      ...(await this.checks(context, machine)),
                  ]
                : await this.checks(context, machine, { only });
        return { rows, verdict: verdictOf(rows) };
    }
}

// invariant: what a machine needs from its owner of its checks is each check that reads another value than the one its
// file expects, with the sentence its plugin gives to bring it back; a check as expected, or one not read, is no need.
export function needed(rows: readonly Row[]): readonly Finding[] {
    return rows
        .filter((row) => row.state === needsALook)
        .map((row) => ({
            repair: row.fix ?? '',
            says: `${row.item} is ${row.have ?? ''}, and its Machinefile expects ${row.want ?? ''}`,
        }));
}
