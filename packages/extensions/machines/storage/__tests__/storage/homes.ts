import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { failed, Mode, refused, thisMac } from '@spwn/core/extension';
import type { Extension, Home } from '@spwn/core/extension';
import { packageData } from '@spwn/test/data';
import { grounds } from '@spwn/test/double';
import { createHash } from 'node:crypto';
import {
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    readlinkSync,
    renameSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';

export const mac = thisMac;

// value: a home that holds npm's folder, and a file of the owner's beside it.
export const npmHome: Readonly<Record<string, string>> = {
    '.npm/_cacache/index': 'index',
    '.npm/_logs/a.log': 'log',
    '.npmrc': 'registry=https://registry.npmjs.org/\n',
};

// value: where npm keeps its cache once its settings moved it, by its path from the home, as the case of npm
// `cache-moved` attests it.
export const npmNow = '.cache/npm';

const folders: string[] = [];

// value: a folder of the proof of its own, which goes at the end of the test that made it.
export function scratch(): string {
    const root = mkdtempSync(join(tmpdir(), 'storage-'));
    folders.push(root);
    return root;
}

// invariant: every folder a test made goes once it ends.
export function cleared(): void {
    for (const folder of folders.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
}

// value: a folder of the proof laid with files, each by its path from it.
export function laid(files: Readonly<Record<string, string>>): string {
    const root = scratch();
    for (const [name, data] of Object.entries(files)) {
        const at = join(root, name);
        mkdirSync(dirname(at), { mode: 0o700, recursive: true });
        writeFileSync(at, data, { mode: 0o600 });
    }
    return root;
}

// value: every file under a folder, by its path from it, to the sum of its bytes; a link is named by where it leads.
export function sums(root: string): Record<string, string> {
    const all: Record<string, string> = {};
    for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
        const at = join(entry.parentPath, entry.name);
        const name = relative(root, at);
        if (entry.isSymbolicLink()) {
            all[name] = createHash('sha256')
                .update(`link ${readlinkSync(at)}`)
                .digest('hex');
        } else if (!lstatSync(at).isDirectory()) {
            all[name] = createHash('sha256').update(readFileSync(at)).digest('hex');
        }
    }
    return Object.fromEntries(Object.entries(all).toSorted(([a], [b]) => a.localeCompare(b)));
}

export function homed(e: Extension, files: Readonly<Record<string, string>>): Machine {
    return newMachine(mac, e).homed(laid(files));
}

// value: This Mac, homed, its home changed in what a test says of the one the engine opened.
export async function homedWith(
    e: Extension,
    root: string,
    change: (home: Home) => Partial<Home>,
): Promise<Machine> {
    const here = newMachine(mac, e).homed(root);
    const home = await here.home();
    Object.assign(here, { home: async () => await Promise.resolve({ ...home, ...change(home) }) });
    return here;
}

// value: a home whose disk does not say when a folder was made.
export function unsure(home: Home): Partial<Home> {
    return {
        identity: async (context, folder) => ({
            ...(await home.identity(context, folder)),
            sure: false,
        }),
    };
}

function unaskedOf(resting: 'stopped' | 'unmade'): Error {
    const look = { repair: 'look', when: 'it ran nothing' };
    const reason = new Mode({ ...look, code: 'machine.resting', resting, type: refused });
    const mode = new Mode({ ...look, code: 'machine.unasked', type: failed });
    return mode.because('dev', reason.of('dev'));
}

function unasked(resting: 'stopped' | 'unmade'): Partial<Home> {
    return { identity: async () => await Promise.reject(unaskedOf(resting)) };
}

// value: a home of a stopped machine and one of a machine not made yet, as the engine says each: nothing was asked of it.
export const asleep = (): Partial<Home> => unasked('stopped');

export const unborn = (): Partial<Home> => unasked('unmade');

// value: a guest not made yet, or stopped, its record naming that system or none: its door refuses each command and
// each reading.
export function unmadeMachine(
    e: Extension,
    system: string,
    was: 'stopped' | 'unmade' = 'unmade',
): Machine {
    const refusing = async (): Promise<never> => await Promise.reject(unaskedOf(was));
    return Object.assign(newMachine('dev', e, system).hosted(), {
        home: async () => await Promise.resolve({ identity: refusing }),
        run: refusing,
    });
}

// value: another folder at the place of npm's, as a tool that made it again leaves it.
export function replacedIn(root: string): void {
    renameSync(join(root, '.npm'), join(root, 'aside'));
    mkdirSync(join(root, '.npm'), { mode: 0o700 });
    writeFileSync(join(root, '.npm', 'new'), 'new', { mode: 0o600 });
}

// value: a home where another folder takes npm's place right before the one shown is erased.
export function swapping(root: string): (home: Home) => Partial<Home> {
    return (home) => ({
        erase: async (context, folder, identity) => {
            replacedIn(root);
            await home.erase(context, folder, identity);
        },
    });
}

export function broken(e: Extension, files: Readonly<Record<string, string>>): Machine {
    return newMachine(mac, e).homedFailing(laid(files), new Error('the disk is gone'));
}

// value: the files of a home, and npm's settings in it set to a value of its cache, as a person writes it.
export function set(
    files: Readonly<Record<string, string>>,
    cache: string,
): Readonly<Record<string, string>> {
    return { ...files, '.npmrc': `registry=https://registry.npmjs.org/\ncache=${cache}\n` };
}

// value: the files of a home, and npm's settings in it as the attested case `cache-moved` lays them, which keep its
// cache at npmNow.
export function npmSettled(
    files: Readonly<Record<string, string>>,
): Readonly<Record<string, string>> {
    const moved = grounds(packageData())['npm/moved']?.['.npmrc'];
    if (moved === undefined) {
        throw new Error('the package attests no ground npm/moved with its .npmrc');
    }
    return { ...files, '.npmrc': moved };
}

// value: a home laid with files whose npm settings keep its cache at npmNow.
export function leaving(e: Extension, files: Readonly<Record<string, string>>): Machine {
    return homed(e, npmSettled(files));
}

export function brokenLeaving(e: Extension, files: Readonly<Record<string, string>>): Machine {
    return broken(e, npmSettled(files));
}
