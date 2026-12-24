import { pasted } from '../../../../kernel/command/pasted.ts';
import { program } from '../../../../kernel/configuration/place.ts';
import { isGiven, isWithheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { sourceChanged } from '../../contract/modes.ts';
import type { Method } from '../domain/method.ts';
import { way } from '../domain/method.ts';
import { same } from '../domain/record.ts';

// value: the digest of every byte of a plugin, and the one of what it does.
type Sums = { readonly runs: string; readonly source: string };

// value: a plugin of a plan as a record is read against it: its name, the method chosen for the machine, and the sum of
// what the Library gave of it.
type Read = Sums & { readonly name: string; readonly method: Method };

// value: what a plan holds a recorded plugin against: the plugins named again, whether it marks a plugin whose file
// changed instead of refusing it, as a Machinefile's key does, the machine's name, and whether what the record says was
// installed is a manager the machine lacks now.
export type Held = {
    readonly lost: boolean;
    readonly named: readonly string[];
    readonly marks: boolean;
    readonly machine: string;
};

// value: whether a plugin is planned, and, for one the key plans again since its file changed, its sum now.
export type Judged = { readonly plans: boolean; readonly changed?: string };

// value: the command that names a plugin again on a machine, which a refusal of the key says as its repair.
export function confirming(plugin: string, machine: string): string {
    return `; run \`${program} plugins install ${plugin} --on ${pasted(machine)} --confirm ${plugin}\``;
}

// invariant: a recorded plugin of which a byte changed since its install. An install that does not name it refuses the
// whole plan. A changed way refuses it whole, named or not. A plugin named again is planned. For a Machinefile's key, a
// changed file plans it again marked with its sum now, which runs only on the word given to the day's apply
// (`consented`); the key's refusal names the command that confirms the plugin again (DECISIONS of 2026-12-10,
// FLEET-CONSENT). What the address of its script serves is held to nothing: it runs as it is fetched by the install
// that plans it.
function changedSince(at: Install, one: Read, held: Held): Judged {
    const named = held.named.includes(one.name);
    if (!named && !held.marks) {
        throw sourceChanged.of(one.name);
    }
    const repair = held.marks ? confirming(one.name, held.machine) : '';
    if (at.way !== way(one.method)) {
        throw sourceChanged.of(`${one.name}: it now installs by ${way(one.method)}${repair}`);
    }
    if (named) {
        return { plans: true };
    }
    return { changed: one.source, plans: true };
}

// invariant: a step that runs by day alone (`daytime`), as the restart of a process, and a step of a plugin planned
// again since its file changed, run only on the word given to the day's apply
// of the plan that shows it, by whoever drives that apply, a person or an agent, since nothing tells the two apart;
// the night withholds the word, so there a changed plugin is `plugins.source-changed` before anything of the plan runs
// or is recorded (DECISIONS of 2026-12-10, FLEET-CONSENT), and its plan fetched none of its scripts (`fetchable`).
export function consented(
    context: Context,
    acts: readonly {
        readonly plugin: string;
        readonly changed?: string;
        readonly daytime?: string;
    }[],
): void {
    const daytime = acts.find((act) => act.daytime !== undefined);
    if (daytime !== undefined && !isGiven(context)) {
        throw sourceChanged.of(
            `${daytime.plugin}: ${daytime.daytime ?? ''}, a step that runs only on the word given to the day's apply of the plan that shows it, which the night never gives`,
        );
    }
    const changed = acts.find((act) => act.changed !== undefined);
    if (changed !== undefined && !isGiven(context)) {
        throw sourceChanged.of(
            `${changed.plugin}: it changed since its install, and its new steps run only on the word given to the day's apply of the plan that shows it, which the night never gives`,
        );
    }
}

// invariant: the night, which `consented` refuses a changed plugin, fetches no script of it.
export function fetchable(context: Context, changed: string | undefined): boolean {
    return changed === undefined || !isWithheld(context);
}

// invariant: a plugin no record holds is planned; a recorded one whose file is the one its install ran is planned again
// only while its record is begun or what it installed is lost; any other is `changedSince`.
export function judged(at: Install | undefined, one: Read, held: Held): Judged {
    if (at === undefined) {
        return { plans: true };
    }
    if (same(at, one)) {
        return { plans: at.begun === true || held.lost };
    }
    return changedSince(at, one, held);
}
