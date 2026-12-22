import type { Installed } from '@spwn/core/engine/engine';
import { codesign } from '@spwn/core/engine/system';
import type { realKernel, Signatures } from '@spwn/core/engine/system';
import { app, clean, id } from '@spwn/core/kernel/configuration/place';
import { withCancel } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { join } from 'node:path';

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

// value: the longest one signature is waited for, in milliseconds.
const patience = 30_000;

// value: who reads a signature, and the clock its wait is held to.
type Reader = {
    readonly clock: Placing['kernel']['clock'];
    readonly signatures: Pick<Signatures, 'identifier'>;
};

// value: the identifier an app is validly signed as; nothing when its signature does not hold, cannot be read or is
// not answered in time, which proves nothing. Only a call that was ended fails here.
async function identifierOf(
    { clock, signatures }: Reader,
    context: Context,
    path: string,
): Promise<string | undefined> {
    const [reading, end] = withCancel(context);
    const waited = new AbortController();
    const late = async (): Promise<undefined> => {
        await clock.timer(clock.now() + patience, waited.signal);
        return undefined;
    };
    try {
        return await Promise.race([signatures.identifier(reading, path), late()]);
    } catch (error) {
        if (context.signal.aborted) {
            throw error;
        }
        return undefined;
    } finally {
        waited.abort();
        end();
    }
}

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
// first launch, so the door on that folder is opened only when the app is taken away. The app is Spwn's when it is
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
    const at = folders.find(
        (folder) => 'value' in real && real.value === join(folder, bundle, commandLine),
    );
    if (at === undefined) {
        return undefined;
    }
    const reader: Reader = {
        clock: kernel.clock,
        signatures: given.signatures ?? codesign(made.system.programs),
    };
    const copied = async (context: Context, path: string): Promise<boolean> => {
        const told = await kernel.boot.lstat(path);
        const led = await kernel.boot.realpath(path);
        return (
            'value' in told &&
            told.value.kind === 'folder' &&
            !('value' in led && led.value === join(at, bundle)) &&
            [id, undefined].includes(await identifierOf(reader, context, path))
        );
    };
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
            const other = join(folders.find((folder) => folder !== at) ?? at, bundle);
            return {
                copies: (await copied(context, other)) ? [other] : [],
                ours: (await identifierOf(reader, context, join(at, bundle))) === id,
                removable: await removable(kernel, at),
            };
        },
    };
}
