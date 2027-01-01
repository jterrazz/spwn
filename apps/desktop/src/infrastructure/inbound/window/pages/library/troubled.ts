import type { Folder } from '../../../../../application/fleet/gateway.ts';
import { named } from '../../../../../application/gateway/shell.ts';

const SETTINGS = 'System Settings, under Privacy & Security, Files & Folders';
const SHARING = 'In Finder, choose File, Get Info, and under Sharing & Permissions';

/** What is wrong with a folder that is not read, and what its owner can do of it. */
export type Trouble = { readonly repair: string; readonly title: string };

// value: why a folder lists no file, in plain words, then what its owner can do. macOS can also hide a folder it keeps
// value: the app out of, so a folder that is not found says so too. The app is named as the window names it.
export function troubleOf(folder: Folder, app: string): Trouble | undefined {
    const { unheard } = folder;
    if (unheard === undefined) {
        return undefined;
    }
    const said = ((): Trouble => {
        switch (unheard.kind) {
            case 'missing': {
                return {
                    repair: `Put it back and its files return by themselves, or close it here. If it is still there, macOS may be hiding it: allow Spwn in ${SETTINGS}.`,
                    title: 'This folder is no longer where you opened it.',
                };
            }
            case 'macos': {
                return {
                    repair: `Allow Spwn in ${SETTINGS}. Its files then return by themselves.`,
                    title: 'macOS does not let Spwn read this folder.',
                };
            }
            case 'rights': {
                return {
                    repair: `${SHARING} give yourself Read & Write. Its files then return by themselves.`,
                    title: 'You do not have the right to read this folder.',
                };
            }
            case 'others': {
                return {
                    repair: `${SHARING} give everyone but you Read only, for the folder and the items in it. Its files then return by themselves.`,
                    title: 'Other people can change this folder, so Spwn does not read it.',
                };
            }
            case 'another': {
                return {
                    repair: 'Copy the folder to have one of your own, open the copy, and close this one here.',
                    title: 'This folder, or something in it, belongs to another user.',
                };
            }
            case 'link': {
                return {
                    repair: 'Put the file or the folder itself where the link is. The files then return by themselves.',
                    title: 'There is a link in this folder, and Spwn follows none.',
                };
            }
            case 'moved': {
                return {
                    repair: 'Close it here, then open the folder it leads to.',
                    title: 'The place of this folder now leads to another one.',
                };
            }
            default: {
                return {
                    repair: `${unheard.said}. Put it right, or close the folder here.`,
                    title: 'Spwn cannot read this folder.',
                };
            }
        }
    })();
    return { repair: named(said.repair, app), title: named(said.title, app) };
}
