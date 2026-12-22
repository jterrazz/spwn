import type { Installed } from '@spwn/core/engine/engine';
import { codesign } from '@spwn/core/engine/system';
import type { realKernel, Signatures } from '@spwn/core/engine/system';
import { app, clean, id } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { join } from 'node:path';

import { copiesIn, identifierOf } from './apart.ts';
import type { Reader } from './apart.ts';
import { commandLine, placesOf } from './shipped.ts';
import type { anew } from './shipped.ts';

// value: what the place of the app is read with: the program that runs, the home and the kernel, the folder of the
// apps every account of the Mac shares, and who reads a signature; the Mac's own unless said.
export type Placing = {
    readonly applications?: string;
    readonly executable: string;
    readonly home: string;
    readonly kernel: ReturnType<typeof realKernel>;
    readonly mac: boolean;
    readonly signatures?: Pick<Signatures, 'identifier'>;
};

const bundle = `${app}.app`;

// value: whether a name is this account's to take away whole: it and all it holds are the account's, on one disk, and
// every folder of it can be written by its owner.
async function ownedWhole(
    kernel: Placing['kernel'],
    path: string,
    device?: bigint,
): Promise<boolean> {
    const told = await kernel.boot.lstat(path);
    if (!('value' in told) || told.value.uid !== kernel.self.uid) {
        return false;
    }
    const { dev, kind, mode } = told.value;
    if (dev !== (device ?? dev)) {
        return false;
    }
    if (kind !== 'folder') {
        return true;
    }
    const names = await kernel.boot.readdir(path);
    if (!('value' in names) || Math.floor(mode / 0o200) % 2 === 0) {
        return false;
    }
    for (const name of names.value) {
        if (!(await ownedWhole(kernel, join(path, name), dev))) {
            return false;
        }
    }
    return true;
}

// invariant: whether the app can go is known before anything does, by the rule its removal holds: the folder of the
// apps is this account's and closed to others, and the app is the account's whole.
async function removable(kernel: Placing['kernel'], at: string): Promise<boolean> {
    const told = await kernel.boot.lstat(at);
    if (!('value' in told) || told.value.uid !== kernel.self.uid) {
        return false;
    }
    const writable = [0o200, 0o2].map((bit) => Math.floor(told.value.mode / bit) % 2 === 1);
    return (
        writable[0] === true &&
        writable[1] === false &&
        (await ownedWhole(kernel, join(at, bundle)))
    );
}

// invariant: the closed command line is installed where it runs from, every link followed: the app of its channel in
// the folder of the apps every account shares or in the home's own, and nowhere else. A plan makes no state before a
// first launch, so the door on that folder is opened only when the app is taken away. An app run from any other folder
// is named where it is, with no door on that folder, so it is never taken away. The app is Spwn's when it is
// validly signed as this channel; the same name in the other folder is a copy unless another program validly signed it,
// or both folders lead to the one app.
export async function placed(
    given: Placing,
    made: ReturnType<typeof anew>,
): Promise<Installed | undefined> {
    const { applications = '/Applications', home, kernel } = given;
    if (!given.mac || home === '/' || !clean(home)) {
        return undefined;
    }
    const folders = [applications, join(home, 'Applications')];
    const real = await kernel.boot.realpath(given.executable);
    const inside = `/${bundle}/${commandLine}`;
    if (!('value' in real) || !real.value.endsWith(inside)) {
        return undefined;
    }
    const at = real.value.slice(0, -inside.length);
    const signatures = given.signatures ?? codesign(made.system.programs);
    const reader: Reader = { kernel, silent: false, signatures };
    const others = folders.filter((folder) => folder !== at);
    const copies = async (context: Context): Promise<string[]> =>
        await copiesIn(
            reader,
            context,
            others.map((folder) => join(folder, bundle)),
            join(at, bundle),
        );
    if (!folders.includes(at)) {
        return {
            app: bundle,
            at,
            program: commandLine,
            whose: async (context) => ({
                apart: true,
                copies: await copies(context),
                ours: false,
                removable: false,
            }),
        };
    }
    return {
        app: bundle,
        apps: async () => {
            const opened = await made.system.opened(placesOf(home).state, home);
            if ('refused' in opened) {
                throw new Error(opened.refused);
            }
            return await opened.local.files(at);
        },
        at,
        program: commandLine,
        whose: async (context) => {
            const [found, signed] = await Promise.all([
                copies(context),
                identifierOf(reader, context, join(at, bundle)),
            ]);
            return { copies: found, ours: signed === id, removable: await removable(kernel, at) };
        },
    };
}
