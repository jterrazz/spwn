import {
    leaf,
    program,
    keychain as service,
    socket,
} from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { elsewhere, noFile, noFolder } from '../../../system/contract/errors.ts';
import type { Files } from '../../../system/contract/files.ts';
import { stillOpen, unremoved } from '../../contract/uninstall.ts';
import type { Left, Uninstall } from '../../contract/uninstall.ts';
import { owned } from './owned.ts';
import type { Whose } from './owned.ts';
import { discarding, is, led, plain, preferred, there, windowed } from './places.ts';
import { dropped } from './preferred.ts';

// value: where the program keeps its parts in the home, by their path from it: the command on PATH, the state, which
// holds its memory, its log, its socket and its lock, the caches, the data, which holds the disks of the machines, and
// the owner's own preferences.
export const command = `.local/bin/${program}`;
export const state = `.local/state/${leaf}`;
export const caches = `.cache/${leaf}`;
const data = `.local/share/${leaf}`;
const settings = `.config/${leaf}`;

// value: where the items of the program's service lie in this Mac's keychain, and its block in the owner's ssh
// configuration, as an uninstall names them.
export const keychained = `keychain: ${service}`;
const sshBlock = '~/.ssh/config: the block of spwn ssh';

// value: the offline CLI can name its bundle before opening the home, even before first launch.
export type Apps = (() => Promise<Files>) | Files;

// value: what an uninstall is handed: whether an engine answers, the home by its path and the door on it, the folder
// of the apps by its path and the door on it, the app's name there and the path of the program inside it, the vault's
// forgetting of the program's items in the keychain, and the taking back of its block from the owner's ssh
// configuration with the path of that file; a part not handed is one this Mac does not have. Whether the home was
// handed whole and clean, and the folders that hold the home and the apps, which tell whether either is itself a link.
export type Install = {
    readonly answers: () => boolean;
    readonly app: string;
    readonly apps: Apps | undefined;
    readonly appsParent: Files | undefined;
    readonly at: string;
    readonly homeParent: (() => Promise<Files>) | undefined;
    readonly whole: boolean;
    readonly forget: (context: Context) => Promise<number>;
    readonly his: string;
    readonly home: (() => Promise<Files>) | undefined;
    readonly path: string;
    readonly program: string;
    readonly unled: ((context: Context) => Promise<void>) | undefined;
    // value: whose the app is, read when it is asked; none takes it as it was found.
    readonly whose: ((context: Context) => Promise<Whose>) | undefined;
};

// value: a part of the program in the home as it is said: its path from the home, the root of the machine said once.
export function inHome(install: Install, part: string): string {
    return `${install.path === '/' ? '' : install.path}/${part}`;
}

// value: one uninstall as it runs: what it took away and what it left, in the order it reached them.
class Taken {
    readonly removed: string[] = [];
    readonly left: Left[] = [];
}

// value: a folder of the program as an uninstall takes it: the door it lies behind, its path there, and how it is said.
type Part = { readonly files: Files; readonly folder: string; readonly said: string };

// invariant: a folder of the program goes whole, with what a run killed while discarding it left beside it under its
// discarding name; a folder already gone is skipped, and any other refusal stops the uninstall there, said by path.
async function discard(context: Context, part: Part, taken: Taken): Promise<void> {
    const { files, folder, said } = part;
    const parent = folder.includes('/') ? folder.slice(0, folder.lastIndexOf('/')) : '.';
    const base = folder.slice(folder.lastIndexOf('/') + 1);
    let names: readonly string[] = [];
    try {
        names = await files.list(context, parent);
    } catch (error) {
        if (!is(error, noFolder.code)) {
            throw unremoved.because(said, error);
        }
    }
    let gone = false;
    let kept = false;
    for (const name of names.filter((one) => one === base || discarding(base).test(one))) {
        try {
            await files.discard(context, parent === '.' ? name : `${parent}/${name}`);
            gone = true;
        } catch (error) {
            if (!is(error, noFolder.code)) {
                throw unremoved.because(said, error);
            }
            kept ||= name === base;
        }
    }
    if (gone) {
        taken.removed.push(said);
    }
    if (kept) {
        taken.left.push({
            path: said,
            why: 'it is no folder, so it is not what Spwn made and was kept as it is; take it away by hand if it is not yours',
        });
    }
}

// invariant: the link the installer made is taken away only when it is a link to the program in the app; a file or a
// link to anything else at its name was put there by another program or by hand, and is kept and said.
async function unlinked(
    context: Context,
    install: Install,
    home: Files,
    taken: Taken,
): Promise<void> {
    const said = inHome(install, command);
    try {
        await home.unlink(context, command, `${install.at}/${install.app}/${install.program}`);
        taken.removed.push(said);
    } catch (error) {
        if (is(error, elsewhere.code)) {
            taken.left.push({
                path: said,
                why: 'it is no link Spwn made to its app, so it was kept as it is',
            });
        } else if (!is(error, noFile.code, noFolder.code)) {
            throw unremoved.because(said, error);
        }
    }
}

// value: the places of an uninstall once each was looked at: the doors on the home and on the apps, none where there is
// none, and the folders a link leads to, which are kept.
type Looked = {
    readonly apps: Files | undefined;
    readonly home: Files | undefined;
    readonly spared: readonly string[];
};

async function homed(install: Install): Promise<Files | undefined> {
    try {
        return await install.home?.();
    } catch (error) {
        if (is(error, noFolder.code, noFile.code)) {
            return undefined;
        }
        throw unremoved.because(install.path, error);
    }
}

// invariant: every place is looked at for a link before the first is touched. The state or the app behind one refuses
// the uninstall with nothing taken away; the caches and what the window keeps, which people move, are spared and said.
async function looked(context: Context, install: Install): Promise<Looked> {
    const home = await homed(install);
    const apps = typeof install.apps === 'function' ? await install.apps() : install.apps;
    const app = `${install.at}/${install.app}`;
    for (const { files, folder, said } of [
        { files: home, folder: state, said: inHome(install, state) },
        { files: apps, folder: install.app, said: app },
    ]) {
        const refusal = files === undefined ? undefined : await led(context, files, folder);
        if (refusal !== undefined) {
            throw unremoved.because(`${said}, before anything was taken away`, refusal);
        }
    }
    const spared: string[] = [];
    for (const folder of [caches, ...windowed]) {
        if (home !== undefined && (await led(context, home, folder)) !== undefined) {
            spared.push(folder);
        }
    }
    return { apps, home, spared };
}

// invariant: what lies in the home goes in this order: the link of the command, the state, the caches, then what the
// window keeps, its preferences last. The disks of the machines and the owner's preferences are never reached: each is
// said where it is when it is there.
async function local(
    context: Context,
    install: Install,
    { home, spared }: Looked,
    taken: Taken,
): Promise<void> {
    if (home === undefined) {
        return;
    }
    if (install.apps !== undefined) {
        await unlinked(context, install, home, taken);
    }
    for (const folder of [state, caches, ...windowed]) {
        if (spared.includes(folder)) {
            taken.left.push({
                path: inHome(install, folder),
                why: 'a link leads there, and Spwn follows none to take a folder away; remove it by hand where the link leads',
            });
            continue;
        }
        await discard(context, { files: home, folder, said: inHome(install, folder) }, taken);
    }
    const went = await dropped(context, home);
    if (went === 'removed') {
        taken.removed.push(inHome(install, preferred));
    } else if (went === 'kept') {
        taken.left.push({
            path: inHome(install, preferred),
            why: 'it is no plain file of its own, so it was kept as it is; take it away by hand if it is not yours',
        });
    }
    if (await there(context, home, data)) {
        taken.left.push({
            path: inHome(install, data),
            why: 'the disks of your machines and what they hold; remove it by hand once you no longer want them',
        });
    }
    if (await there(context, home, settings)) {
        taken.left.push({
            path: inHome(install, settings),
            why: 'your preferences, written by you; remove it by hand once you no longer want it',
        });
    }
}

// invariant: Spwn's block is taken back from the owner's ssh configuration, its bytes alone; one that cannot be taken
// back is left, said with why, and stops nothing.
async function unled(context: Context, install: Install, taken: Taken): Promise<void> {
    try {
        await install.unled?.(context);
    } catch {
        taken.left.push({
            path: sshBlock,
            why: "your ssh configuration could not be read or written, so Spwn's block is left; take out the lines between its two markers by hand",
        });
    }
}

// invariant: the items of the program's service are taken from the keychain last, by the vault, the one part that
// reaches it, and said removed when there were any; a keychain that cannot be reached or refuses leaves them, says so,
// and stops nothing.
async function forgotten(context: Context, install: Install, taken: Taken): Promise<void> {
    try {
        if ((await install.forget(context)) > 0) {
            taken.removed.push(keychained);
        }
    } catch {
        taken.left.push({
            path: keychained,
            why: 'the keychain could not be reached, or did not let them go, so the items Spwn keeps there are left; remove them in Keychain Access',
        });
    }
}

// invariant: nothing is taken from a home handed in part or written unclean, nor from a home or a folder of the apps
// whose own name is a link; each is refused by its path before any part goes.
async function sound(context: Context, install: Install): Promise<void> {
    if (!install.whole) {
        throw unremoved.because(
            install.path,
            new Error('the home is no whole path written clean, so nothing was reached'),
        );
    }
    if (install.home !== undefined && install.homeParent !== undefined) {
        let parent: Files;
        try {
            parent = await install.homeParent();
        } catch (error) {
            throw unremoved.because(install.path, error);
        }
        await plain(context, parent, install.path);
    }
    await plain(context, install.appsParent, install.at);
}

// invariant: an uninstall runs only while no engine answers, so nothing it takes away is in use. It takes away what is
// the program's alone, by an exact list: the link of its command when it points into the app, its state, its caches,
// its app, its block in the owner's ssh configuration and the items of its service in the keychain. A part already gone
// is skipped, and a part a killed run left half discarded is finished, so a run again finishes what a run cut short
// began. An app kept is said last, so what its owner still has to do is what they read last. No link is followed out of the home or the folder of the apps; the disks of the machines and the owner's
// preferences are never touched, and are said where they are.
export async function uninstall(context: Context, found: Install): Promise<Uninstall> {
    if (found.answers()) {
        throw stillOpen.of(`${inHome(found, state)}/${socket}`);
    }
    await sound(context, found);
    const { left, own: install } = await owned(context, found, inHome(found, command));
    const places = await looked(context, install);
    const taken = new Taken();
    await local(context, install, places, taken);
    if (places.apps !== undefined) {
        const said = `${install.at}/${install.app}`;
        await discard(context, { files: places.apps, folder: install.app, said }, taken);
    }
    await unled(context, install, taken);
    await forgotten(context, install, taken);
    return { removed: taken.removed, left: [...taken.left, ...left] };
}
