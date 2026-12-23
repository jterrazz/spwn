import { desktopKey } from '@spwn/core/engine/engine/contract/preferences';
import type { Runner } from '@spwn/core/engine/system/contract';
import { noProgram } from '@spwn/core/engine/system/contract/errors';
import { id, program as ours, preferences } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { held } from '@spwn/core/kernel/failure/failure';
import { isAbsolute } from 'node:path';

import { UnopenedError } from '../../../application/gateway/engine.ts';
import type { Desktop } from '../../../application/gateway/engine.ts';
import { preferred } from './preferred.ts';
import type { Own } from './preferred.ts';

// value: the identifier the desktop app's bundle is built with, its channel's id, which macOS opens it by.
export const bundle = id;

// value: the app by its bundle's identifier; in the background neither brought to the front nor shown.
export function wordsOf(background: boolean): readonly string[] {
    return background ? ['-g', '-j', '-b', bundle] : ['-b', bundle];
}

// value: the program `open` runs when the owner's preferences name none.
const standing = '/usr/bin/open';

// invariant: the program `open` runs is the one the owner's preferences name as `desktop`, else macOS's own: never one
// the folder it is typed in names, nor the environment, the window or the wire. macOS's own is looked for on a Mac
// alone: elsewhere a program of that path opens files, and no app of Spwn stands there to be opened.
export function openerOf(own: Own, mac: boolean): () => Promise<string> {
    return async () => {
        const named = await preferred(own, desktopKey);
        if (named === '' && !mac) {
            throw new UnopenedError(
                "Spwn's app runs on a Mac, and this computer is none",
                `run \`${ours} open\` on your Mac, or name in ~/${preferences()} the program that opens it from here: \`desktop: /whole/path/of/the/program\``,
            );
        }
        return named === '' ? standing : named;
    };
}

// value: why the program did not run: one that is not there is said with the file that names it, anything else as it is.
function unstarted(program: string, error: unknown): unknown {
    return held(error)?.mode.code === noProgram.code
        ? new UnopenedError(
              `${program} is no program that can be run`,
              `write in ~/${preferences()} the whole path of a program that is there, \`desktop: /whole/path/of/the/program\`, or take the line \`desktop\` away on a Mac`,
          )
        : error;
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
                `\`desktop\` in your preferences names "${program}", which is no path from the root: name the program by its whole path`,
            );
        }
        const command = { args: wordsOf(background), env: this.#env, program };
        const ran = await this.#runner.run(context, command).catch((error: unknown) => {
            throw unstarted(program, error);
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
