import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Manifest } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import { stepFailed } from '../../contract/modes.ts';
import { stillNeeded as neededHere } from '../../contract/needed.ts';
import { entries, signOf } from '../domain/method.ts';
import { undoes } from '../domain/steps.ts';
import type { Library } from './gateway/gateway.ts';
import { manifestOf } from './giving.ts';
import type { Act, Notice, Planned } from './planning.ts';
import { shownNames } from './saying.ts';

// value: what an install script put on the machine, as far as the record says it, or the plugin's file for a record that
// does not: the sign it leaves, or its address, or how many lines it has: its words can hold a token.
function scriptedBy(record: Install, manifest: Manifest | undefined): string {
    const { sign } = record;
    const ways = manifest?.app === undefined ? [] : entries(manifest.app);
    const signs = ways.flatMap((one) => signOf(one) ?? []);
    const left = sign ?? (signs.length === 1 ? signs[0] : undefined);
    const [ran = ''] = shownNames(record);
    return left === undefined ? ` It ran ${ran}.` : ` It left ${left}.`;
}

// invariant: a removal takes back what a script did by the script and the rights its install recorded, never by what the
// Library holds now. A script with no such record leaves what it did, and the removal says so.
export function undone(
    record: Install,
    needed: (name: string) => boolean,
    manifest: Manifest | undefined,
): { readonly acts: readonly Act[]; readonly notices: readonly Notice[] } {
    const { names, plugin, removal, way } = record;
    if (way !== 'script') {
        return { acts: [], notices: [] };
    }
    if (names.some(needed)) {
        const says = `${plugin}: what its install script did stays, since another plugin installed there runs the same one.`;
        return { acts: [], notices: [{ plugin, says }] };
    }
    if (removal === undefined) {
        const says = `${plugin}: what its install script did stays on the machine, since Spwn holds no script that takes it back.${scriptedBy(record, manifest)} Remove it yourself if you want it gone`;
        return { acts: [], notices: [{ plugin, says }] };
    }
    return { acts: [{ fetched: false, plugin, step: undoes(plugin, removal) }], notices: [] };
}

// value: every plugin the ones given require, through each other, as the Library gives them now.
async function requiredBy(
    context: Context,
    library: Library,
    name: string,
): Promise<ReadonlySet<string>> {
    const all = new Set<string>();
    const asking = [name];
    for (const one of asking) {
        const manifest = await manifestOf(context, library, one);
        for (const required of manifest?.requires ?? []) {
            if (!all.has(required)) {
                all.add(required);
                asking.push(required);
            }
        }
    }
    return all;
}

// value: a plugin with every plugin recorded on the machine that needs it, through each other, in the order of the records.
export async function needingOf(
    context: Context,
    library: Library,
    records: readonly Pick<Install, 'plugin'>[],
    name: string,
): Promise<readonly string[]> {
    const all: string[] = [];
    for (const { plugin } of records) {
        const requires = await requiredBy(context, library, plugin);
        if (plugin === name || requires.has(name)) {
            all.push(plugin);
        }
    }
    return all;
}

// invariant: what a script put on the machine goes only once no plugin that stays there needs it.
export async function stillNeeded(
    context: Context,
    library: Library,
    leaving: readonly Install[],
    staying: readonly Pick<Install, 'plugin'>[],
): Promise<readonly Notice[]> {
    const undoing = leaving.filter((one) => one.removal !== undefined);
    if (undoing.length === 0) {
        return [];
    }
    const needs = new Map<string, ReadonlySet<string>>();
    for (const { plugin } of staying) {
        needs.set(plugin, await requiredBy(context, library, plugin));
    }
    return undoing.flatMap(({ plugin }) => {
        const by = [...needs].filter(([, all]) => all.has(plugin)).map(([one]) => one);
        const them = by.join(' and ');
        return by.length === 0
            ? []
            : [
                  {
                      plugin,
                      says: `${them} ${by.length === 1 ? 'needs' : 'need'} ${plugin}, so ${plugin} stays. Remove ${them} first, or together with it`,
                  },
              ];
    });
}

const say = (notices: readonly Notice[]) => notices.map((one) => one.says).join('; ');

// invariant: a removal by name takes back every plugin it names, or nothing.
export function wholly({ mute = [], wanted = [] }: Pick<Planned, 'mute' | 'wanted'>): void {
    if (wanted.length > 0) {
        throw neededHere.of(say(wanted));
    }
    if (mute.length > 0) {
        throw stepFailed.of(say(mute));
    }
}
