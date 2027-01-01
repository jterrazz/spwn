import type { Act } from './acts.ts';
import { appNamed } from './apps.ts';
import { titleOf } from './folders.ts';
import { isLeft, plainName, saidLeft, together } from './leftalone.ts';
import type { Titled } from './leftalone.ts';
import type { Call } from './model.ts';
import { servedOf } from './read.ts';
import type { Consequence, Said, View } from './viewed.ts';
import { plain, seatName, text } from './viewed.ts';

export const UPDATE = 'plugins.update';

// value: the apps an update names, one name as the engine holds it for each.
const appsOf = (call: Call): readonly string[] =>
    text(call, 'plugin')
        .split(' ')
        .filter((one) => one !== '');

// value: the apps of an update in a person's words: one by its title, several by their number.
function updatedApps(call: Call, view: Pick<View, 'library'>): string {
    const apps = appsOf(call);
    const [one = ''] = apps;
    return apps.length > 1 ? `${String(apps.length)} apps` : appNamed(one, view.library);
}

// value: each app of an update by its title: the one its question gave it, or the one of the Library.
export const titledIn = (call: Call, library: View['library'] = []): readonly Titled[] =>
    appsOf(call).map((plugin) => ({
        plugin,
        title: call.shown?.titles?.[plugin] ?? appNamed(plugin, library),
    }));

export function sourced(call: Call): Said {
    const name = text(call, 'name');
    return plain(name, {
        body: 'Spwn reads its files at the commit its clone is at now. No machine is touched.',
        title: `Update the shared source ${name}?`,
        verb: 'Update',
    });
}

// invariant: closing a folder is asked with what stays: its files on the disk, and the machines made from them.
export function closed(call: Call, view: View): Said {
    const source = text(call, 'name');
    const folder = view.folders?.find((one) => one.name === source);
    const name = folder === undefined ? source : titleOf(folder);
    return plain(name, {
        body: 'Spwn forgets this folder and no longer lists its files. Nothing is deleted from your disk and no machine changes. A machine that follows one of its files keeps what it has, and gets nothing new from it until you open this folder again.',
        title: `Close the folder ${name}?`,
        verb: 'Close folder',
    });
}

export function updated(call: Call, view: View): Said {
    const machine = text(call, 'on');
    const versions =
        appsOf(call).length > 1
            ? 'the new versions over the old ones'
            : 'the new version over the old one';
    return plain(machine, {
        body: `Spwn installs ${versions}.`,
        title: `Update ${updatedApps(call, view)} on ${seatName(view, machine)}?`,
        verb: 'Update',
    });
}

// value: the engine's step that moves one package of an app (packages/core/machine/plugin, each manager's `update`), and the one
// value: that reads what a manager holds first, which changes no app.
const MOVES =
    /^(?:\S+: )?update (?:the (?:formula|(?<cask>cask)) )?(?<name>\S+)(?: \((?<version>[^)]+)\))?(?: with \S+)? for (?<plugin>[^\s,]+)(?<root>, as root)?$/iu;
export const READS = /^(?:\S+: )?refresh the lists of /iu;

type Step = { readonly raw: string; readonly said: string };
type Move = {
    readonly cask: boolean;
    readonly name: string;
    readonly plugin: string;
    readonly root: boolean;
    readonly version: string | undefined;
};

function moveOf({ raw }: Step): Move | undefined {
    const { cask, name, plugin, root, version } = MOVES.exec(raw)?.groups ?? {};
    return name === undefined || plugin === undefined
        ? undefined
        : { cask: cask !== undefined, name, plugin, root: root !== undefined, version };
}

// value: the version a row showed an app at, whichever of its two names the plan gives it.
const shownAt = (call: Call, plugin: string): string | undefined =>
    Object.entries(call.shown?.from ?? {}).find(
        ([name]) => plainName(name) === plainName(plugin),
    )?.[1];

// value: one app that moves, from the version its row showed to the one the plan brings.
function lineOf(move: Move, alone: boolean, call: Call, view: View): Consequence {
    const app = appNamed(move.plugin, view.library);
    const from = alone ? shownAt(call, move.plugin) : undefined;
    const to = move.version ?? 'the newest version';
    const about = alone ? app : `${app}, ${move.name}`;
    return {
        text:
            from === undefined || from === '' || from === to
                ? `${about} to ${to}`
                : `${about}: ${from} → ${to}`,
        ...(move.root && { note: 'needs administrator rights' }),
    };
}

// value: what is said of the applications an update replaces on this Mac, which one that is open may not take well; a
// value: command has nothing to close.
function closing(call: Call, moves: readonly Move[], view: View): string {
    const here = view.devices.some(({ id, local }) => local && id === text(call, 'on'));
    const titled = moves
        .filter(({ cask }) => here && cask)
        .map(({ plugin }) => ({ plugin, title: appNamed(plugin, view.library) }));
    const apps = titled.filter(
        ({ title }, at) => titled.findIndex((one) => one.title === title) === at,
    );
    if (apps.length === 0) {
        return '';
    }
    return apps.length > 1
        ? ` ${together(apps)} are replaced: close them first if they are open.`
        : ` ${together(apps)} is replaced. Close it first if it is open.`;
}

// value: how long the same apps usually take to update together: each step the engine runs begins by its app.
function timeOf(call: Call, steps: readonly Step[], view: View): number | undefined {
    const run = steps.filter(({ raw }) => !isLeft(raw));
    const part = new Set(run.flatMap(({ raw }) => /^(?<app>\S+): /u.exec(raw)?.groups?.app ?? []));
    return part.size === 0 || view.usual === undefined
        ? undefined
        : servedOf(view.usual(call, [...part].join(',')));
}

// invariant: every app that moves has its line, in the order of the page, and a sentence this window does not know is
// invariant: said whole after them: what else moves with it is never dropped. An app the engine leaves is not asked
// invariant: about, and with none to move nothing is. It is timed by past updates of the very same apps.
export function movedBy(asked: Act, steps: readonly Step[], view: View): Act {
    if (steps.every(({ raw }) => READS.test(raw))) {
        throw new Error('There is nothing left to update here. Check now reads it again.');
    }
    const { usual: _, ...act } = asked;
    const { call } = asked;
    const usual = timeOf(call, steps, view);
    const apps = appsOf(call).map(plainName);
    const moves = steps.map(moveOf).filter((one) => one !== undefined);
    const moving = new Set(moves.map(({ plugin }) => plainName(plugin)));
    const others = steps.filter((one) => moveOf(one) === undefined && !READS.test(one.raw));
    const beside = others.filter(({ raw }) => !isLeft(raw)).map(({ said }) => ({ text: said }));
    if (moves.length === 0 && beside.length === 0) {
        const left = saidLeft(
            titledIn(call, view.library),
            others.map(({ raw }) => raw),
        );
        throw new Error(`Nothing was updated. ${left}`);
    }
    const at = ({ plugin }: Move): number => apps.indexOf(plainName(plugin));
    const lines = moves
        .toSorted((one, other) => at(one) - at(other))
        .map((move) => {
            const alone = moves.filter(({ plugin }) => plugin === move.plugin).length === 1;
            return lineOf(move, alone, call, view);
        });
    const plugin = appsOf(call)
        .filter((one) => moves.length === 0 || moving.has(plainName(one)))
        .join(' ');
    const { body, title } = updated({ ...call, inputs: { ...call.inputs, plugin } }, view);
    return {
        ...act,
        ...(usual === undefined ? {} : { usual }),
        body: `${body}${closing(call, moves, view)}`,
        consequences: [...lines, ...beside],
        exact: steps.map(({ said }) => said),
        title,
    };
}
