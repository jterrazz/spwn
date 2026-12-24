import { marked, Mode, unchanged } from '@spwn/core/extension';
import type { Context, Home, Machine, Sight } from '@spwn/core/extension';

import { keeps, leaves, listed, spelled } from '../../contract/acts.ts';
import type { Left } from '../../contract/acts.ts';
import {
    held,
    homeless,
    linked,
    machineOff,
    machineUnmade,
    noData,
    notErased,
    notLeft,
    notMoved,
    replaced,
    unsaid,
    untold,
} from '../../contract/storage.ts';
import type { Erased, Moved, PluginInput } from '../../contract/storage.ts';
import { placed } from '../domain/settings.ts';

// invariant: a home is the one the machine hands, the one door of its files: This Mac's through the door of its files,
// a virtual machine's through its own commands, and a machine that hands none is refused.
async function homeOf(context: Context, machine: Machine): Promise<Home> {
    try {
        return await machine.home(context);
    } catch (error) {
        throw homeless.because(machine.name(), error);
    }
}

async function holds(context: Context, home: Home, folder: string): Promise<boolean> {
    try {
        return await home.holds(context, folder);
    } catch (error) {
        throw linked.because(folder, error);
    }
}

// value: why a folder of a machine could not be told: the machine is stopped or not made yet, as the reason the
// engine gave in place of asking it says, or a link stands there.
function untoldOf(machine: Machine, folder: string, error: unknown): Error {
    const asked = error instanceof Error && 'unwrap' in error ? error.unwrap : undefined;
    const reason: unknown = typeof asked === 'function' ? asked.call(error) : undefined;
    const resting =
        reason instanceof Error && 'mode' in reason && reason.mode instanceof Mode
            ? reason.mode.resting
            : undefined;
    if (machine.guest() && resting === 'stopped') {
        return machineOff.of(machine.name());
    }
    return machine.guest() && resting === 'unmade'
        ? machineUnmade.of(machine.name())
        : linked.because(folder, error);
}

// invariant: a folder is first looked at here, so a machine that runs nothing is said to be so before a word of links.
async function identityOf(
    context: Context,
    machine: Machine,
    home: Home,
    folder: string,
): ReturnType<Home['identity']> {
    try {
        return await home.identity(context, folder);
    } catch (error) {
        throw untoldOf(machine, folder, error);
    }
}

// value: the mark of the folders a free would empty, by what each is and never by what it holds; none for a home that
// cannot tell them, as one where a link stands at a folder, or whose disk does not tell a folder from another.
export async function markOf(
    context: Context,
    machine: Machine,
    folders: readonly string[],
): Promise<string> {
    try {
        const home = await homeOf(context, machine);
        const all: string[] = [];
        for (const folder of folders) {
            const { is, sure } = await identityOf(context, machine, home, folder);
            if (!sure) {
                return '';
            }
            all.push(folder, is);
        }
        return marked([machine.name(), ...all]);
    } catch {
        return '';
    }
}

// value: a folder an erase takes, and what tells it from another put at its name.
type Found = { readonly folder: string; readonly identity: string };

// invariant: an erase takes a plugin's folders of the table through the home of the door alone. Every folder is
// judged before any goes: one that is a link, or behind one, or that its disk does not tell from another, refuses the
// whole erase, however it is asked, and so does one its disk holds under another spelling, which may be the owner's
// own. A folder not there is no folder to erase. The mark tells the machine and each
// folder of the table by what it is, never by what it holds.
export async function erasable(
    context: Context,
    machine: Machine,
    input: PluginInput,
): Promise<{ readonly folders: readonly Found[]; readonly home: Home; readonly seen: string }> {
    const kept = keeps.find((one) => one.plugin === input.plugin);
    if (kept === undefined) {
        throw noData.of(input.plugin);
    }
    const home = await homeOf(context, machine);
    const all: Found[] = [];
    for (const folder of kept.folders) {
        const { is, spelled: found, sure } = await identityOf(context, machine, home, folder);
        if (found !== undefined) {
            throw spelled.of(`found ${found}, expected ${folder}`);
        }
        if (!sure) {
            throw untold.of(folder);
        }
        all.push({ folder, identity: is });
    }
    return {
        folders: all.filter((one) => one.identity !== ''),
        home,
        seen: marked([machine.name(), ...all.flatMap((one) => [one.folder, one.identity])]),
    };
}

// invariant: the question of an erase carries the mark of what it would take. A folder that cannot be read, or told from
// another, is refused here with why, before anyone is asked: a question with no mark would hold the answer to nothing.
export async function shown(
    context: Context,
    machine: Machine,
    input: PluginInput,
): Promise<Sight> {
    const { seen } = await erasable(context, machine, input);
    return { seen };
}

// value: how an erase that failed is said: another folder that took the place is there, whole, and else what is left.
async function failedOf(
    context: Context,
    home: Home,
    { folder, identity }: Found,
    error: unknown,
): Promise<Error> {
    const now = await home.identity(context, folder).catch(() => ({ is: '' }));
    const other = now.is !== '' && now.is !== identity;
    return (other ? replaced : notErased).because(folder, error);
}

// invariant: the name typed erases what its question showed: another folder at the place, or the machine made again,
// asks again before anything goes, and a folder put there since this look is refused by the home and kept.
export async function erase(
    context: Context,
    machine: Machine,
    input: PluginInput,
): Promise<Erased> {
    const { folders, home, seen } = await erasable(context, machine, input);
    unchanged(
        context,
        `what ${input.plugin} keeps in the home of ${machine.name()}: ${listed(input.plugin)}`,
        seen,
    );
    const erased: string[] = [];
    for (const one of folders) {
        try {
            await home.erase(context, one.folder, one.identity);
        } catch (error) {
            throw await failedOf(context, home, one, error);
        }
        erased.push(one.folder);
    }
    return { machine: machine.name(), plugin: input.plugin, erased };
}

async function settingsOf(context: Context, home: Home, left: Left): Promise<Uint8Array> {
    try {
        const [settings] = await home.read(context, left.settings);
        return settings;
    } catch (error) {
        throw unsaid.because(`${left.plugin}: ${left.settings}`, error);
    }
}

// invariant: the place a tool's settings name for its folder, below the home: one under `~/` as it is, one whole as
// the home reads it, and none for a value of neither form or one that is not below the home.
async function placeOf(context: Context, home: Home, left: Left): Promise<string> {
    const place = placed(await settingsOf(context, home, left), left.key);
    if (!place.set) {
        throw notLeft.of(`${left.folder}: ${left.plugin} keeps it there`);
    }
    let to = place.below;
    let below = place.below !== '';
    if (place.whole !== '') {
        try {
            [to, below] = await home.within(context, place.whole);
        } catch (error) {
            throw unsaid.because(`${left.plugin}: ${left.settings} sets ${left.key}`, error);
        }
    }
    if (!below) {
        throw unsaid.of(
            `${left.plugin}: ${left.settings} sets ${left.key} to no path below the home`,
        );
    }
    if (
        to === left.folder ||
        to.startsWith(`${left.folder}/`) ||
        left.folder.startsWith(`${to}/`)
    ) {
        throw notLeft.of(`${left.folder}: ${left.plugin} keeps it there`);
    }
    return to;
}

function parentOf(at: string): string {
    const slash = at.lastIndexOf('/');
    return slash === -1 ? '.' : at.slice(0, slash);
}

// invariant: a move takes the folder a plugin left to where its tool's settings say it keeps it now, read below the
// home, through the home of the door alone, with no program run: one that is not there, settings that name no place,
// or the place the tool still keeps it, or one inside the other, is nothing to move; a link at either place or on
// their way refuses it, and so does anything already at the place, which a move never replaces. Every refusal comes
// before the first file is copied, and the door keeps the source whole until every file landed with its bytes.
export async function movable(
    context: Context,
    machine: Machine,
    input: PluginInput,
): Promise<{
    readonly from: string;
    readonly home: Home;
    readonly seen: string;
    readonly to: string;
}> {
    const left = leaves.find((one) => one.plugin === input.plugin);
    if (left === undefined) {
        throw notLeft.of(input.plugin);
    }
    const home = await homeOf(context, machine);
    const { is, sure } = await identityOf(context, machine, home, left.folder);
    if (is === '') {
        throw notLeft.of(left.folder);
    }
    const to = await placeOf(context, home, left);
    if (await holds(context, home, to)) {
        throw held.of(to);
    }
    const seen = sure ? marked([machine.name(), input.plugin, left.folder, is, to]) : '';
    return { from: left.folder, home, seen, to };
}

// invariant: the name typed moves the folder its question showed to the place it showed: settings that name another place
// since, or another folder, ask again before the first file is copied.
export async function move(context: Context, machine: Machine, input: PluginInput): Promise<Moved> {
    const { from, home, seen, to } = await movable(context, machine, input);
    unchanged(context, `${from} of the home of ${machine.name()}, to ${to} now`, seen);
    try {
        const parent = parentOf(to);
        if (parent !== '.') {
            await home.make(context, parent);
        }
        await home.move(context, from, to);
    } catch (error) {
        throw notMoved.because(from, error);
    }
    return { machine: machine.name(), plugin: input.plugin, from, to };
}
