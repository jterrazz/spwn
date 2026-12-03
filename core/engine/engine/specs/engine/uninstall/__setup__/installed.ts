import {
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    readlinkSync,
    realpathSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { Program } from '../../../../../../kernel/command/command.ts';
import { background } from '../../../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../../../kernel/secret/value.ts';
import { createSystem, realKernel } from '../../../../../system/composition.ts';
import type { Files } from '../../../../../system/contract/files.ts';
import { Keychain } from '../../../../../vault/specs/vault/__setup__/keychain.adapter.ts';
import { compose, over } from '../../../../composition.ts';
import type { Spaces, World } from '../../../../composition.ts';

export const context = background();
export const program = 'Contents/MacOS/spwn-next';
export const app = 'Spwn Next.app';
export const started = { pid: 0, since: '', socket: '' };
export const closed = { answers: () => false };
export const open = { answers: () => true };

const encoder = new TextEncoder();
const system = createSystem(
    realKernel((exit) => {
        throw new Error('the process was asked to end', { cause: exit });
    }),
);
const made: string[] = [];

// value: the folders the proofs made, taken away after each test.
export function cleaned(): void {
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
}

export type Place = { readonly apps: string; readonly home: string; readonly root: string };

// value: a folder of the proof's own, resolved, holding a home, a folder of the apps, and the state the door of the
// proof is opened with, beside them and never in the home.
export function scratch(): Place {
    const temporary = mkdtempSync(join(tmpdir(), 'engine-uninstall-'));
    const root = realpathSync(temporary);
    made.push(root);
    for (const one of ['home', 'apps', 'state']) {
        mkdirSync(join(root, one), { mode: 0o700 });
    }
    return { apps: join(root, 'apps'), home: join(root, 'home'), root };
}

export function lay(at: string, data = 'laid', mode = 0o600): void {
    mkdirSync(dirname(at), { mode: 0o700, recursive: true });
    writeFileSync(at, data, { mode });
}

export async function doorOn(root: string, folder: string): Promise<Files> {
    const told = await system.opened(join(root, 'state'), root);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return await told.local.files(folder);
}

// value: a Mac where Spwn is installed: its app beside another app, and in the home the link the installer made to the
// program in the app, two links of another program beside it, that program's state, Spwn's state, caches, disks and
// the owner's preferences.
export function uninstallable(at = '/Applications'): Place {
    const place = scratch();
    lay(join(place.apps, app, program), '1.0.0', 0o755);
    lay(join(place.apps, 'Other.app/Contents/Info.plist'), 'theirs', 0o644);
    mkdirSync(join(place.home, '.local/bin'), { recursive: true });
    symlinkSync(`${at}/${app}/${program}`, join(place.home, '.local/bin/spwn-next'));
    symlinkSync('/opt/other/bin/other', join(place.home, '.local/bin/other'));
    symlinkSync('/opt/other/bin/tool', join(place.home, '.local/bin/tool'));
    lay(join(place.home, '.local/state/spwn-next/logs/engine.log'), 'line');
    lay(join(place.home, '.local/state/spwn-next/memory.db'), 'rows');
    lay(join(place.home, '.local/state/other/kept'), "another program's");
    lay(join(place.home, '.local/share/spwn-next/vms/dev/disk.img'), 'disk');
    return place;
}

// value: the keychain of a Mac as the vault reaches it, where Spwn's vault kept two items, beside an item another
// program keeps under its own service.
export async function kept(): Promise<Keychain> {
    const keys = new Keychain();
    keys.others.set('com.other', new Map([['token', encoder.encode('theirs')]]));
    for (const item of ['vault.head', 'vault.github']) {
        await keys.keep(context, item, hold(item, encoder.encode(`value of ${item}`)));
    }
    return keys;
}

export function untouched(keys: Keychain): boolean {
    const others = keys.others.get('com.other');
    return (
        keys.others.size === 1 &&
        others?.size === 1 &&
        new TextDecoder().decode(others.get('token')) === 'theirs'
    );
}

export type Told = (...args: readonly string[]) => Promise<readonly [number, string, string]>;

export function toldOf(world: World, spaces?: Spaces): Told {
    const core = spaces === undefined ? compose(world) : over(world, spaces);
    const told = new Program({ calls: core.calls, name: 'spwn' });
    return async (...args) => {
        const [exit, answered, refused] = await told.told(context, args);
        return [exit, answered.trim(), refused.trim()] as const;
    };
}

// value: what a proof hands the engine beside its home: the door on the apps, where the app is said to lie, the
// keychain and the process.
export type Handed = {
    readonly apps?: Files;
    readonly at?: string;
    readonly keys?: Keychain;
    readonly process?: World['process'];
};

// value: the command line of an engine whose home and apps are folders of the proof: the app at `/Applications` unless
// said, the doors handed, the process and the keychain as the proof says.
export async function uninstalling(place: Place, given: Handed): Promise<Told> {
    const apps = given.apps ?? (await doorOn(place.root, place.apps));
    return toldOf({
        home: { files: async () => await doorOn(place.root, place.home), path: place.home },
        install: { app, apps, at: given.at ?? '/Applications', program },
        process: given.process ?? closed,
        started,
        ...(given.keys === undefined ? {} : { keychain: given.keys }),
    });
}

export function names(folder: string): readonly string[] {
    try {
        return readdirSync(folder).toSorted();
    } catch {
        return [];
    }
}

// value: what a folder holds, entry by entry below it: a folder by its mode, a file by its mode and bytes, a link by
// its target.
export function heldIn(root: string): ReadonlyMap<string, string> {
    const seen = new Map<string, string>();
    for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
        const path = join(entry.parentPath, entry.name);
        const name = path.slice(root.length + 1);
        const stat = lstatSync(path);
        if (stat.isSymbolicLink()) {
            seen.set(name, `link ${readlinkSync(path)}`);
        } else if (stat.isDirectory()) {
            seen.set(name, `folder ${stat.mode.toString(8)}`);
        } else {
            seen.set(name, `file ${stat.mode.toString(8)} ${readFileSync(path, 'utf8')}`);
        }
    }
    return seen;
}

export function without(
    seen: ReadonlyMap<string, string>,
    ...own: readonly string[]
): ReadonlyMap<string, string> {
    return new Map(
        [...seen].filter(
            ([name]) => !own.some((one) => name === one || name.startsWith(`${one}/`)),
        ),
    );
}

// value: a door on the folder of the apps that refuses to discard anything, as one the program cannot write.
export function refusingDiscard(files: Files): Files {
    return {
        ...files,
        discard: async () => {
            await Promise.reject(new Error('the folder of the apps is not yours to write'));
        },
    };
}

export const disksLeft = (home: string): string =>
    `{"path":"${home}/.local/share/spwn-next","why":"the disks of your machines and what they hold; remove it by hand once you no longer want them"}`;
