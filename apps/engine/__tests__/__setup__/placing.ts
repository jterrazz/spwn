import { realKernel, unsigned } from '@spwn/core/engine/system';
import { Program } from '@spwn/core/kernel/command/command';
import { background } from '@spwn/core/kernel/confirmation/context';
import { lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { alone } from '../../alone.ts';
import { short } from './ground.ts';

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

export const app = 'Spwn Next.app';
export const inside = 'Contents/Resources/bin/spwn';

// value: a Mac of the proof's own: the folder of the apps every account shares, the home and its own folder of apps,
// the identifier each app is validly signed as, the paths that belong to another account, the link of the
// command, and the apps whose signature was asked, in order.
export type Mac = {
    readonly foreign: Set<string>;
    readonly home: string;
    readonly link: string;
    readonly own: string;
    readonly read: string[];
    readonly shared: string;
    readonly signed: Map<string, Error | Promise<string> | string>;
};

export function macOf(): Mac {
    const root = short();
    const home = join(root, 'home');
    const link = join(home, '.local/bin/spwn-next');
    mkdirSync(join(root, 'Applications'), { mode: 0o700 });
    mkdirSync(join(home, 'Applications'), { mode: 0o700, recursive: true });
    mkdirSync(dirname(link), { mode: 0o700, recursive: true });
    const own = join(home, 'Applications');
    const shared = join(root, 'Applications');
    return { foreign: new Set(), home, link, own, read: [], shared, signed: new Map() };
}

// value: the kernel of that Mac: a path of another account is said to be the system's, and no wait passes 50 ms.
function kernelOf(mac: Mac): typeof kernel {
    const { boot, clock } = kernel;
    return {
        ...kernel,
        boot: {
            ...boot,
            lstat: async (path) => {
                const told = await boot.lstat(path);
                return 'value' in told && mac.foreign.has(path)
                    ? { value: { ...told.value, uid: 0 } }
                    : told;
            },
        },
        clock: {
            ...clock,
            timer: async (at, cancelled) => {
                await clock.timer(Math.min(at, clock.now() + 50), cancelled);
            },
        },
    };
}

// value: an app laid in a folder, signed as `identifier` when one is given, and the command line inside it.
export function laid(mac: Mac, folder: string, identifier?: string, name = app): string {
    const cli = join(folder, name, inside);
    mkdirSync(dirname(cli), { mode: 0o700, recursive: true });
    writeFileSync(cli, 'command');
    if (identifier !== undefined) {
        mac.signed.set(join(folder, name), identifier);
    }
    return cli;
}

type Told = { readonly exit: number; readonly said: string };

// value: one process of the closed command line run from `executable`: what it answers each uninstall, its two streams
// as one.
export async function processOf(
    mac: Mac,
    executable: string,
): Promise<(...words: readonly string[]) => Promise<Told>> {
    const calls = await alone({
        applications: mac.shared,
        cwd: mac.home,
        executable,
        home: mac.home,
        kernel: kernelOf(mac),
        mac: true,
        signatures: {
            identifier: async (_context, path) => {
                mac.read.push(path);
                const identifier = mac.signed.get(path);
                if (identifier instanceof Error) {
                    throw identifier;
                }
                if (identifier === undefined) {
                    throw unsigned.of(`${path}: code object is not signed at all`);
                }
                return await identifier;
            },
        },
    });
    const program = new Program({ calls, name: 'spwn-next' });
    return async (...words) => {
        const [exit, out, refused] = await program.told(background(), [
            'engine',
            'uninstall',
            ...words,
        ]);
        return { exit, said: `${out}${refused}` };
    };
}

export async function uninstalled(
    mac: Mac,
    executable: string,
    ...words: readonly string[]
): Promise<Told> {
    const ask = await processOf(mac, executable);
    return await ask(...words);
}

// value: whether a text says the app or its link goes, and whether it names both, kept, by their paths.
export function saysKept(said: string, mac: Mac, at: string): { goes: boolean; named: boolean } {
    const goes = ['uninstall: the app of Spwn', 'take away the app', `"${mac.link}"`];
    return {
        goes: goes.some((words) => said.includes(words)),
        named: said.includes(at) && said.includes(`its command at ${mac.link}`),
    };
}

export const confirmed = ['--confirm', 'uninstall'];
export const there = (path: string): boolean =>
    lstatSync(path, { throwIfNoEntry: false }) !== undefined;
