import type { Installed } from '@spwn/core/engine/engine';
import { codesign, unsigned } from '@spwn/core/engine/system';
import type { realKernel, Signatures } from '@spwn/core/engine/system';
import { app, clean, id } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { held } from '@spwn/core/kernel/failure/failure';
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

// value: the identifier an app is validly signed as; nothing when its signature does not hold.
async function identifierOf(
    signatures: Pick<Signatures, 'identifier'>,
    context: Context,
    path: string,
): Promise<string | undefined> {
    try {
        return await signatures.identifier(context, path);
    } catch (error) {
        if (held(error)?.mode.code === unsigned.code) {
            return undefined;
        }
        throw error;
    }
}

// invariant: the closed command line is installed where it runs from, every link followed: the app of its channel in
// the folder of the apps every account shares or in the home's own, and nowhere else. A plan makes no state before a
// first launch, so the door on that folder is opened only when the app is taken away. The app is Spwn's when it is
// validly signed as this channel; the same name in the other folder is a copy unless another program validly signed it.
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
    const signatures = given.signatures ?? codesign(made.system.programs);
    const copied = async (context: Context, path: string): Promise<boolean> => {
        const told = await kernel.boot.lstat(path);
        return (
            'value' in told &&
            told.value.kind === 'folder' &&
            [id, undefined].includes(await identifierOf(signatures, context, path))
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
                ours: (await identifierOf(signatures, context, join(at, bundle))) === id,
            };
        },
    };
}
