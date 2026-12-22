import { fileConfiguration } from '@spwn/core/engine/engine';
import { noFile } from '@spwn/core/engine/system';
import type { realKernel } from '@spwn/core/engine/system';
import type { Runner } from '@spwn/core/engine/system/contract';
import { resolve, read as shaped } from '@spwn/core/kernel/configuration/configuration';
import { id } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { cliSection } from '@spwn/engine/faces';
import { isAbsolute, join } from 'node:path';

import type { Desktop } from '../../../application/gateway/engine.ts';

type Kernel = Pick<ReturnType<typeof realKernel>, 'boot' | 'named'>;

// value: the identifier the desktop app's bundle is built with, its channel's id, which macOS opens it by.
export const bundle = id;

// value: the app by its bundle's identifier; in the background neither brought to the front nor shown.
export function wordsOf(background: boolean): readonly string[] {
    return background ? ['-g', '-j', '-b', bundle] : ['-b', bundle];
}

// invariant: the file of the configuration is read in the folder the command line runs in, by a descriptor opened on
// it with no link followed, a plain file alone, and never past its bound; one that is not there is no section.
function fileIn(kernel: Kernel, folder: string): Parameters<typeof fileConfiguration>[0] {
    return {
        read: async (_context, name, most) => {
            const path = join(folder, name);
            const opened = await kernel.boot.openFile(path);
            if (!('value' in opened)) {
                const said = kernel.named(opened.errno);
                throw said === 'ENOENT' ? noFile.of(path) : new Error(`${path}: ${said}`);
            }
            try {
                const described = await kernel.boot.fstat(opened.value);
                if (!('value' in described) || described.value.kind !== 'file') {
                    throw new Error(`${path} is no plain file`);
                }
                const chunks: Uint8Array[] = [];
                let total = 0;
                for (;;) {
                    const chunk = await kernel.boot.read(opened.value, most + 1 - total);
                    if (!('value' in chunk)) {
                        throw new Error(`${path}: ${kernel.named(chunk.errno)}`);
                    }
                    if (chunk.value.length === 0) {
                        break;
                    }
                    chunks.push(chunk.value);
                    total += chunk.value.length;
                    if (total > most) {
                        throw new Error(`${path} is longer than ${String(most)} bytes`);
                    }
                }
                return { bytes: Buffer.concat(chunks), owner: described.value.uid };
            } finally {
                await kernel.boot.close(opened.value);
            }
        },
    };
}

// value: the command line's section of the file of the project, none when the file or the section is not there.
async function sectionIn(kernel: Kernel, folder: string, uid: number, context: Context) {
    const sections = await fileConfiguration(fileIn(kernel, folder), uid).file(context);
    return sections.get(cliSection.name);
}

// value: the file a person names an editor of their own in, empty once it names one.
export function editorUnset(
    kernel: Kernel,
    folder: string,
    uid: number,
): (context: Context) => Promise<string> {
    return async (context) => {
        const own = await sectionIn(kernel, folder, uid, context);
        return own?.has('editor') === true ? '' : join(folder, 'configuration.yaml');
    };
}

// invariant: the program `open` runs is the key `desktop` of the command line's section and the editor of `preferences
// edit` its key `editor`, each read from the file of the project alone, its default when the file sets none: never the
// environment, the window or the wire.
export function configuredIn(
    kernel: Kernel,
    folder: string,
    uid: number,
    key: 'desktop' | 'editor' = 'desktop',
): (context: Context) => Promise<string> {
    return async (context) => {
        const own = await sectionIn(kernel, folder, uid, context);
        const resolved = resolve(
            [cliSection],
            own === undefined ? {} : { file: new Map([[cliSection.name, own]]) },
        );
        return shaped(cliSection, resolved.get(cliSection.name) ?? new Map())[key];
    };
}

// invariant: the desktop app is started by one program, named by its path from the root, run with the words above as
// its arguments, never through a shell, and handed the environment of a program run at the terminal alone. A program
// named by no path from the root is refused before anything runs. What the program said when it refused is the error,
// word for word, or how it ended when it said nothing.
export class Opener implements Desktop {
    readonly #env: readonly string[];
    readonly #program: (context: Context) => Promise<string>;
    readonly #runner: Runner;

    constructor(given: {
        readonly env: readonly string[];
        readonly program: (context: Context) => Promise<string>;
        readonly runner: Runner;
    }) {
        this.#env = given.env;
        this.#program = given.program;
        this.#runner = given.runner;
    }

    async open(context: Context, background: boolean): Promise<void> {
        const program = await this.#program(context);
        if (!isAbsolute(program)) {
            throw new Error(
                `cli.desktop names "${program}", which is no path from the root: name the program by its whole path`,
            );
        }
        const ran = await this.#runner.run(context, {
            args: wordsOf(background),
            env: this.#env,
            program,
        });
        if (ran.exit === 0) {
            return;
        }
        const said = `${ran.output}${ran.errors}`.trim();
        throw new Error(
            said === '' ? `${program} ended with the status ${String(ran.exit)}` : said,
        );
    }
}
