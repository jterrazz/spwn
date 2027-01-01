import type { Folder } from '../../../../../application/fleet/gateway.ts';
import type { Unheard } from '../../../../../application/fleet/unheard.ts';
import { named } from '../../../../../application/gateway/shell.ts';

const SETTINGS = 'System Settings, under Privacy & Security, Files & Folders';
const SHARING = 'In Finder, choose File, Get Info, and under Sharing & Permissions';

/** What is wrong with a folder that is not read, and what its owner can do of it. */
export type Trouble = { readonly repair: string; readonly title: string };

// value: each cause the engine tells apart, in plain words, then what the owner of the folder can do. macOS can also hide
// value: a folder it keeps the app out of, so a folder that is not found says so too.
const TROUBLES: Readonly<Record<Exclude<Unheard['kind'], 'other'>, Trouble>> = {
    another: {
        repair: 'Copy the folder to have one of your own, open the copy, and close this one here.',
        title: 'This folder, or something in it, belongs to another user.',
    },
    closed: {
        repair: 'Close it here, then open a folder inside it that holds your Machinefiles.',
        title: 'Spwn never opens a whole disk, your home itself or a folder that holds its own data.',
    },
    file: {
        repair: 'Close it here, then open the folder it is in.',
        title: 'This is a file, not a folder.',
    },
    link: {
        repair: 'Put the file or the folder itself where the link is. The files then return by themselves.',
        title: 'There is a link in this folder, and Spwn follows none.',
    },
    macos: {
        repair: `Allow Spwn in ${SETTINGS}. Its files then return by themselves.`,
        title: 'macOS does not let Spwn read this folder.',
    },
    missing: {
        repair: `Put it back and its files return by themselves, or close it here. If it is still there, macOS may be hiding it: allow Spwn in ${SETTINGS}.`,
        title: 'This folder is no longer where you opened it.',
    },
    moved: {
        repair: 'Close it here, then open the folder it leads to.',
        title: 'The place of this folder now leads to another one.',
    },
    others: {
        repair: `${SHARING} give everyone but you Read only, for the folder and the items in it. Its files then return by themselves.`,
        title: 'Other people can change this folder, so Spwn does not read it.',
    },
    rights: {
        repair: `${SHARING} give yourself Read only. Its files then return by themselves.`,
        title: 'You do not have the right to read this folder.',
    },
};

// value: why a folder lists no file, and what its owner can do. The app is named as the window names it.
export function troubleOf({ unheard }: Folder, app: string): Trouble | undefined {
    if (unheard === undefined) {
        return undefined;
    }
    const said =
        unheard.kind === 'other'
            ? {
                  repair: `${unheard.said}. Put it right, or close the folder here.`,
                  title: 'Spwn cannot read this folder.',
              }
            : TROUBLES[unheard.kind];
    return { repair: named(said.repair, app), title: named(said.title, app) };
}
