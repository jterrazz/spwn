import type { Context, Home, Machine } from '@spwn/core/extension';

import { keeps, leaves } from '../../contract/acts.ts';
import type { Left } from '../../contract/acts.ts';
import {
    held,
    homeless,
    linked,
    noData,
    notErased,
    notLeft,
    notMoved,
    unsaid,
} from '../../contract/storage.ts';
import type { Erased, Moved, PluginInput } from '../../contract/storage.ts';
import { placed } from '../domain/settings.ts';
import { commanded } from './commanded.ts';

// invariant: a virtual machine's home is reached by its own commands, and every other machine's through the door
// of This Mac, which refuses all but This Mac.
async function homeOf(context: Context, machine: Machine): Promise<Home> {
    if (machine.guest()) {
        return commanded(machine);
    }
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

// invariant: an erase takes a plugin's folders of the table through the home of the door alone. Every folder is
// judged before any goes: one that is a link, or behind one, refuses the whole erase, and a folder not there is no
// folder to erase.
export async function erase(
    context: Context,
    machine: Machine,
    input: PluginInput,
): Promise<Erased> {
    const kept = keeps.find((one) => one.plugin === input.plugin);
    if (kept === undefined) {
        throw noData.of(input.plugin);
    }
    const home = await homeOf(context, machine);
    const there: string[] = [];
    for (const folder of kept.folders) {
        if (await holds(context, home, folder)) {
            there.push(folder);
        }
    }
    const erased: string[] = [];
    for (const folder of there) {
        try {
            await home.erase(context, folder);
        } catch (error) {
            throw notErased.because(folder, error);
        }
        erased.push(folder);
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
export async function move(context: Context, machine: Machine, input: PluginInput): Promise<Moved> {
    const left = leaves.find((one) => one.plugin === input.plugin);
    if (left === undefined) {
        throw notLeft.of(input.plugin);
    }
    const home = await homeOf(context, machine);
    if (!(await holds(context, home, left.folder))) {
        throw notLeft.of(left.folder);
    }
    const to = await placeOf(context, home, left);
    if (await holds(context, home, to)) {
        throw held.of(to);
    }
    try {
        const parent = parentOf(to);
        if (parent !== '.') {
            await home.make(context, parent);
        }
        await home.move(context, left.folder, to);
    } catch (error) {
        throw notMoved.because(left.folder, error);
    }
    return { machine: machine.name(), plugin: input.plugin, from: left.folder, to };
}
