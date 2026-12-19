import type { Identity } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Share } from '../../../../hypervisor/contract/hypervisor.ts';
import { badMount } from '../../../contract/modes.ts';
import { mounts } from '../../domain/machine.ts';
import { halted, joined } from './said.ts';
import type { At } from './said.ts';
import type { Home } from './ssh.ts';

// value: the folders a run shares, as the door read them before the run: the home, each folder by its path from it,
// the share handed to the hypervisor, and the device and number it had.
export type Shared = {
    readonly folders: readonly string[];
    readonly home: Home | undefined;
    readonly seen: readonly Identity[];
    readonly shares: readonly Share[];
};

const none: Shared = { folders: [], home: undefined, seen: [], shares: [] };

// value: where the owner's home is and which of its folders no machine shares.
export type Housing = {
    readonly home: ((context: Context) => Promise<Home>) | undefined;
    readonly unshared: readonly string[];
};

function lastName(folder: string): string {
    return folder.slice(folder.lastIndexOf('/') + 1);
}

function inside(home: string, folder: string): string {
    return `${home.replace(/\/+$/u, '')}/${folder}`;
}

// value: a door that cannot answer refuses, as one that says the folder is under or above another.
async function refusing(asked: Promise<boolean>): Promise<boolean> {
    return await asked.then(
        (holds) => holds,
        () => true,
    );
}

// invariant: a folder shared is told from what no machine shares by the device and the number of each folder, as the
// door knows them, never by a name: it is neither inside nor above a folder of unshared, in the home or in the
// account's home when that lies below it, nor the home or the account's home, nor above either. So a name of another
// case, a link standing for one of them, or a HOME above the account's own home reaches none. A door that cannot
// answer refuses the folder.
async function apart(
    context: Context,
    home: Home,
    unshared: readonly string[],
    folder: string,
): Promise<void> {
    const kept = [...unshared];
    const homes: string[] = [];
    const prefix = `${home.path.replace(/\/+$/u, '')}/`;
    if (home.account !== '' && home.account.startsWith(prefix)) {
        const below = home.account.slice(prefix.length);
        homes.push(below);
        kept.push(...unshared.map((each) => `${below}/${each}`));
    }
    if (await refusing(home.files.under(context, folder, kept))) {
        throw badMount.of(folder);
    }
    for (const each of [...homes, ...kept]) {
        if (await refusing(home.files.under(context, each, [folder]))) {
            throw badMount.of(folder);
        }
    }
}

// invariant: a folder is shared only once the door of the home reached it as a folder by its path, with no link on
// the way, and `apart` found it apart from all no machine shares; it is then handed to the run by the home's path and
// its own, under its last name as its tag, beside the device and number the door read it by. A folder refused is
// `machine.bad-mount`, and nothing is shared.
export async function shares(
    context: Context,
    housing: Housing,
    folders: readonly string[],
): Promise<Shared> {
    const [first] = folders;
    if (first === undefined) {
        return none;
    }
    if (housing.home === undefined) {
        throw badMount.of(first);
    }
    const home = await housing.home(context);
    const handed: Share[] = [];
    const seen: Identity[] = [];
    for (const folder of folders) {
        mounts(folder, housing.unshared);
        let identity: Identity;
        try {
            identity = await home.files.identity(context, folder);
        } catch (error) {
            throw badMount.because(folder, error);
        }
        await apart(context, home, housing.unshared, folder);
        handed.push({ folder: inside(home.path, folder), readOnly: false, tag: lastName(folder) });
        seen.push(identity);
    }
    return { folders, home, seen, shares: handed };
}

// invariant: the hypervisor is handed a path, which it opens itself, so once a run started each folder it shares is
// read again by the door of the home: one that is no longer the folder that was read, by its device and its number, a
// link above all, stops the machine hard, and the start is `machine.bad-mount`.
export async function still(context: Context, shared: Shared, at: At): Promise<void> {
    for (const [index, folder] of shared.folders.entries()) {
        const before = shared.seen[index];
        const now = await shared.home?.files.identity(context, folder).catch(() => undefined);
        if (
            before !== undefined &&
            now !== undefined &&
            before.dev === now.dev &&
            before.ino === now.ino
        ) {
            continue;
        }
        const why = badMount.of(
            `${folder}: it changed since it was read, so the machine was stopped`,
        );
        throw joined(why, await halted(context, at));
    }
}
