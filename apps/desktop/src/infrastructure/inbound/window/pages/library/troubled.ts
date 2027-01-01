import type { Folder } from '../../../../../application/fleet/gateway.ts';
import { named } from '../../../../../application/gateway/shell.ts';

const SETTINGS = 'System Settings, under Privacy & Security, Files & Folders';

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
                    repair: 'In Finder, choose File, Get Info, and give yourself Read & Write under Sharing & Permissions.',
                    title: 'You do not have the right to read this folder.',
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
