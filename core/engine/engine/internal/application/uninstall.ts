import type { Plan } from '../../../../kernel/call/meta.ts';
import {
    leaf,
    program,
    keychain as service,
    socket,
} from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { elsewhere, noFile, noFolder } from '../../../system/contract/errors.ts';
import type { Files } from '../../../system/contract/files.ts';
import { stillOpen, unremoved } from '../../contract/uninstall.ts';
import type { Left, Uninstall } from '../../contract/uninstall.ts';

// value: where the program keeps its parts in the home, by their path from it: the command on PATH, the state, which
// holds its memory, its log, its socket and its lock, the caches, the data, which holds the disks of the machines, and
// the owner's own preferences.
const command = `.local/bin/${program}`;
const state = `.local/state/${leaf}`;
const caches = `.cache/${leaf}`;
const data = `.local/share/${leaf}`;
const settings = `.config/${leaf}`;

// value: where the items of the program's service lie in this Mac's keychain, and its block in the owner's ssh
// configuration, as an uninstall names them.
const keychained = `keychain: ${service}`;
const sshBlock = '~/.ssh/config: the block of spwn ssh';

// value: what an uninstall is handed: whether an engine answers, the home by its path and the door on it, the folder
// of the apps by its path and the door on it, the app's name there and the path of the program inside it, the vault's
// forgetting of the program's items in the keychain, and the taking back of its block from the owner's ssh
// configuration with the path of that file; a part not handed is one this Mac does not have.
export type Install = {
    readonly answers: () => boolean;
    readonly app: string;
    readonly apps: Files | undefined;
    readonly at: string;
    readonly forget: (context: Context) => Promise<number>;
    readonly his: string;
    readonly home: (() => Promise<Files>) | undefined;
    readonly path: string;
    readonly program: string;
    readonly unled: ((context: Context) => Promise<void>) | undefined;
};

function is(error: unknown, ...codes: readonly string[]): boolean {
    const code = held(error)?.mode.code;
    return code !== undefined && codes.includes(code);
}

function escaped(name: string): string {
    return name.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
}

// value: a folder the door discards, renamed beside itself under 8 random bytes, which a killed run leaves there.
function discarding(name: string): RegExp {
    return new RegExp(`^\\.${escaped(name)}\\.spwn-[0-9a-f]{16}$`, 'u');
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
    for (const name of names.filter((one) => one === base || discarding(base).test(one))) {
        try {
            await files.discard(context, parent === '.' ? name : `${parent}/${name}`);
            gone = true;
        } catch (error) {
            if (!is(error, noFolder.code)) {
                throw unremoved.because(said, error);
            }
        }
    }
    if (gone) {
        taken.removed.push(said);
    }
}

async function there(context: Context, files: Files, folder: string): Promise<boolean> {
    try {
        await files.list(context, folder);
        return true;
    } catch {
        return false;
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
    const said = `${install.path}/${command}`;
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

// invariant: what lies in the home goes in this order: the link of the command, the state, the caches. The disks of
// the machines and the owner's preferences are never reached: each is said where it is when it is there.
async function local(context: Context, install: Install, taken: Taken): Promise<void> {
    if (install.home === undefined) {
        return;
    }
    let home: Files;
    try {
        home = await install.home();
    } catch (error) {
        if (is(error, noFolder.code, noFile.code)) {
            return;
        }
        throw unremoved.because(install.path, error);
    }
    if (install.apps !== undefined) {
        await unlinked(context, install, home, taken);
    }
    await discard(context, { files: home, folder: state, said: `${install.path}/${state}` }, taken);
    await discard(
        context,
        { files: home, folder: caches, said: `${install.path}/${caches}` },
        taken,
    );
    if (await there(context, home, data)) {
        taken.left.push({
            path: `${install.path}/${data}`,
            why: 'the disks of your machines and what they hold; remove it by hand once you no longer want them',
        });
    }
    if (await there(context, home, settings)) {
        taken.left.push({
            path: `${install.path}/${settings}`,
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

// invariant: an uninstall runs only while no engine answers, so nothing it takes away is in use. It takes away what is
// the program's alone, by an exact list: the link of its command when it points into the app, its state, its caches,
// its app, its block in the owner's ssh configuration and the items of its service in the keychain. A part already gone
// is skipped, and a part a killed run left half discarded is finished, so a run again finishes what a run cut short
// began. No link is followed out of the home or the folder of the apps; the disks of the machines and the owner's
// preferences are never touched, and are said where they are.
export async function uninstall(context: Context, install: Install): Promise<Uninstall> {
    if (install.answers()) {
        throw stillOpen.of(`${install.path}/${state}/${socket}`);
    }
    const taken = new Taken();
    await local(context, install, taken);
    if (install.apps !== undefined) {
        const said = `${install.at}/${install.app}`;
        await discard(context, { files: install.apps, folder: install.app, said }, taken);
    }
    await unled(context, install, taken);
    await forgotten(context, install, taken);
    return { removed: taken.removed, left: taken.left };
}

// invariant: the plan of an uninstall is the uninstall said in its order, with what it may take away; nothing is read
// to say it.
export function uninstallPlan(install: Install): Plan {
    const writes: string[] = [];
    if (install.home !== undefined) {
        if (install.apps !== undefined) {
            writes.push(`${install.path}/${command}`);
        }
        writes.push(`${install.path}/${state}`, `${install.path}/${caches}`);
    }
    if (install.apps !== undefined) {
        writes.push(`${install.at}/${install.app}`);
    }
    if (install.unled !== undefined && install.his !== '') {
        writes.push(install.his);
    }
    writes.push(keychained);
    return {
        steps: [
            'refuse while Spwn is open',
            'take away the link of the command on PATH, only when it points into the app',
            'take away the folder of what Spwn keeps for itself: its memory, its log and its socket',
            "take away Spwn's caches",
            'take away the app',
            "take Spwn's block back from your ssh configuration, when it holds what Spwn wrote; say when it is left",
            `take away the items Spwn keeps in this Mac's keychain, under ${service}; say when they are left`,
            'leave the disks of your machines and your preferences, and say where they are',
        ],
        writes,
    };
}
