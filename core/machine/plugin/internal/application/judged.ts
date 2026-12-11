import { isGiven } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Method } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import { sourceChanged } from '../../contract/modes.ts';
import { way } from '../domain/method.ts';

// value: a plugin of a plan as a record is read against it: its name, the method chosen for the machine, and the sum of
// what the Library gave of it.
type Read = { readonly name: string; readonly method: Method; readonly source: string };

// value: what a plan holds a recorded plugin against: the digest of the body its script fetched, none for every other
// way, the plugins named again, whether it marks a plugin whose file changed instead of refusing it, as a Machinefile's
// key does, and the machine's name.
export type Held = {
    readonly digest: string;
    readonly named: readonly string[];
    readonly marks: boolean;
    readonly machine: string;
};

// value: whether a plugin is planned, and, for one the key plans again since its file changed, its sum now.
export type Judged = { readonly plans: boolean; readonly changed?: string };

// value: the command that names a plugin again on a machine, which a refusal of the key says as its repair.
function confirming(plugin: string, machine: string): string {
    return `; run \`spwn plugins install ${plugin} --on ${machine} --confirm ${plugin}\``;
}

// invariant: a recorded plugin of which a byte changed since its install. An install that does not name it refuses the
// whole plan. A changed way refuses it whole, named or not. A plugin named again is planned. For a Machinefile's key, a
// body its script fetches that is not the one its record ran refuses the whole plan, whether its file changed too or
// not, since nobody announced that installer; a changed file over the same body plans it again marked with its sum
// now, which runs only on the word given to the day's apply (`consented`); the key's refusal names the command that
// confirms the plugin again (DECISIONS of 2026-12-10, FLEET-CONSENT).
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
    if ((at.body ?? '') !== held.digest) {
        const since = at.source === one.source ? 'while its file did not' : 'since its install';
        throw sourceChanged.of(
            `${one.name}: the body its script fetches changed ${since}${repair}`,
        );
    }
    return { changed: one.source, plans: true };
}

// invariant: a step of a plugin planned again since its file changed runs only on the word given to the day's apply
// of the plan that shows it, by whoever drives that apply, a person or an agent, since nothing tells the two apart;
// the night withholds the word, so there a changed plugin is `plugins.source-changed` before anything of the plan runs
// or is recorded (DECISIONS of 2026-12-10, FLEET-CONSENT).
export function consented(
    context: Context,
    acts: readonly { readonly plugin: string; readonly changed?: string }[],
): void {
    const changed = acts.find((act) => act.changed !== undefined);
    if (changed !== undefined && !isGiven(context)) {
        throw sourceChanged.of(
            `${changed.plugin}: it changed since its install, and its new steps run only on the word given to the day's apply of the plan that shows it, which the night never gives`,
        );
    }
}

// invariant: a plugin no record holds is planned; a recorded one whose file and fetched body are the ones its install
// ran is planned again only while its record is begun; any other is `changedSince`.
export function judged(at: Install | undefined, one: Read, held: Held): Judged {
    if (at === undefined) {
        return { plans: true };
    }
    if (at.source === one.source && (at.body ?? '') === held.digest) {
        return { plans: at.begun === true };
    }
    return changedSince(at, one, held);
}
