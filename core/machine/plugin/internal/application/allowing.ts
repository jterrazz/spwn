import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { noPermission, placeUnopened } from '../../contract/allow.ts';
import type { Allowed, AllowInput } from '../../contract/allow.ts';
import type { Changed } from '../../contract/documents.ts';
import { foresaid, leftToDo, needingOf, opening, placeOf } from '../domain/permitted.ts';
import type { Needing, Place } from '../domain/permitted.ts';
import { missingPlugin, sourcedNames } from './naming.ts';
import type { Act } from './planning.ts';
import type { Chosen, Handed } from './reading.ts';
import { osOf } from './system.ts';

type Said = { readonly plugin: string; readonly says: string };

// value: the plugins a plan installs something of, on a Mac, whose app needs what only a person allows. A machine is
// asked its system only when one of them does.
export async function needing(
    context: Context,
    { handed, machine }: { readonly handed: Handed; readonly machine: Machine },
    chosen: readonly Chosen[],
    acts: readonly Act[],
): Promise<readonly Needing[]> {
    const found = chosen
        .filter(({ name }) => acts.some((act) => act.plugin === name && act.refreshes !== true))
        .flatMap(({ manifest, name }) => needingOf(name, manifest) ?? []);
    return found.length > 0 && (await osOf(context, machine, handed.wait)) === 'macos' ? found : [];
}

export function foretoldOf(needs: readonly Needing[]): readonly Said[] {
    return needs.map((one) => ({ plugin: one.plugin, says: foresaid(one) }));
}

// invariant: Spwn opens a page and nothing else: it neither gives a permission nor reads the database of macOS that
// keeps them, and says that it cannot tell whether one was given.
async function opens(context: Context, machine: Machine, { page }: Place): Promise<boolean> {
    const ran = await machine.run(context, '/usr/bin/open', page).catch(() => undefined);
    return ran?.exit === 0;
}

const unread = 'macOS does not tell Spwn whether you allowed it';

function sentence(says: string): string {
    return `${says.charAt(0).toUpperCase()}${says.slice(1)}`;
}

function others(one: Needing, machine: Machine, but: string): readonly string[] {
    const { version } = machine.facts();
    return one.needs
        .filter((each) => each !== but)
        .map(
            (each) =>
                `Also ${leftToDo(one, each, placeOf(each, version))}. \`${opening(one.plugin, machine.name(), each)}\` opens it`,
        );
}

// invariant: an install a person asked for opens the first place it leaves them, once, as its plan said. A place that
// did not open is said, and is no failure: the app is installed.
export async function afterwards(
    context: Context,
    machine: Machine,
    changed: Changed,
    needs: readonly Needing[],
): Promise<Changed> {
    const says: string[] = [];
    for (const [at, one] of needs.entries()) {
        const [first] = one.needs;
        if (first !== undefined) {
            const place = placeOf(first, machine.facts().version);
            const opened = at === 0 && (await opens(context, machine, place));
            const how = opened
                ? 'It is open on that Mac'
                : `\`${opening(one.plugin, machine.name(), first)}\` opens it`;
            says.push(
                `${one.plugin}: one thing is left to you: ${leftToDo(one, first, place)}. ${how}. ${unread}`,
                ...others(one, machine, first),
            );
        }
    }
    return says.length === 0
        ? changed
        : { ...changed, notices: [...(changed.notices ?? []), ...says] };
}

// value: the plugin named, as the Library holds it, with what its app needs on that machine.
async function askedOf(
    context: Context,
    { handed, machine }: { readonly handed: Handed; readonly machine: Machine },
    typed: string,
): Promise<Needing> {
    const [name = typed] = await sourcedNames(context, handed.library, typed);
    const [manifest, found] = await handed.library.plugin(context, name);
    if (!found || manifest === undefined) {
        throw await missingPlugin(context, handed.library, name);
    }
    const one = needingOf(name, manifest);
    if (one === undefined || (await osOf(context, machine, handed.wait)) !== 'macos') {
        throw noPermission.of(`${name} on ${machine.name()}`);
    }
    return one;
}

export async function allowing(
    context: Context,
    handed: Handed,
    machine: Machine,
    input: AllowInput,
): Promise<Allowed> {
    const one = await askedOf(context, { handed, machine }, input.plugin);
    const wanted = input.permission ?? '';
    const permission = wanted === '' ? one.needs[0] : one.needs.find((each) => each === wanted);
    if (permission === undefined) {
        throw noPermission.of(`${one.plugin}: ${wanted}; it needs ${one.needs.join(', ')}`);
    }
    const place = placeOf(permission, machine.facts().version);
    const left = leftToDo(one, permission, place);
    if (!(await opens(context, machine, place))) {
        throw placeUnopened.of(left);
    }
    return {
        machine: machine.name(),
        permission,
        plugin: one.plugin,
        says: [
            `${sentence(left)}. It is open on that Mac. If the app is not in the list, open the app once, then look again`,
            ...others(one, machine, permission),
            unread,
        ],
    };
}
