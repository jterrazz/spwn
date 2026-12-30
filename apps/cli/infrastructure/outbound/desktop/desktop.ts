import { desktopKey } from '@spwn/core/engine/engine/contract/preferences';
import type { Runner } from '@spwn/core/engine/system/contract';
import { noProgram } from '@spwn/core/engine/system/contract/errors';
import {
    id,
    app as name,
    program as ours,
    preferences,
} from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { held } from '@spwn/core/kernel/failure/failure';
import { isAbsolute } from 'node:path';

import { UnopenedError } from '../../../application/gateway/engine.ts';
import type { Desktop } from '../../../application/gateway/engine.ts';
import { preferred } from './preferred.ts';
import type { Own } from './preferred.ts';

// value: the identifier the desktop app's bundle is built with, its channel's id, which macOS opens it by.
export const bundle = id;

// value: the app by its path, or by its bundle's identifier when none is given; in the background neither brought to
// the front nor shown.
export function wordsOf(background: boolean, app?: string): readonly string[] {
    const named = app === undefined ? ['-b', bundle] : [app];
    return background ? ['-g', '-j', ...named] : named;
}

// value: where the command line stands inside the app it ships in.
const inside = '/Contents/Resources/bin/spwn';

// invariant: the app a command belongs to is the one its own file stands in, once every link to it is followed: macOS
// knows an app by its identifier only once it was opened, and may know another copy by it. A command that stands in no
// app belongs to none.
function appOf(
    executable: string,
    boot: Pick<Own['kernel']['boot'], 'realpath'>,
): () => Promise<string | undefined> {
    return async () => {
        const real = await boot.realpath(executable);
        const app =
            'value' in real && real.value.endsWith(inside)
                ? real.value.slice(0, -inside.length)
                : '';
        return app.endsWith('.app') ? app : undefined;
    };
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

// value: what macOS's own `open` says of an identifier it knows no app by.
const unknown = 'LSCopyApplicationURLsForBundleIdentifier() failed';

// invariant: the desktop app is started by one program, named by its path from the root, run with the words above as
// its arguments, never through a shell, and handed the environment of a program run at the terminal alone. macOS's own
// is handed the app this command belongs to by its path, and the identifier when it belongs to none; any other program
// the owner named is handed the identifier, since it may open the app of another computer. A program named by no
// path from the root is refused before anything runs. An app macOS cannot find is said with how to have one; what else
// the program said when it refused is the error, word for word, or how it ended when it said nothing.
class Opener implements Desktop {
    readonly #app: () => Promise<string | undefined>;
    readonly #env: readonly string[];
    readonly #program: (context: Context) => Promise<string>;
    readonly #runner: Runner;

    constructor(given: {
        readonly app: () => Promise<string | undefined>;
        readonly env: readonly string[];
        readonly program: (context: Context) => Promise<string>;
        readonly runner: Runner;
    }) {
        this.#app = given.app;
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
        const app = program === standing ? await this.#app() : undefined;
        const command = { args: wordsOf(background, app), env: this.#env, program };
        const ran = await this.#runner.run(context, command).catch((error: unknown) => {
            throw unstarted(program, error);
        });
        if (ran.exit === 0) {
            return;
        }
        const said = `${ran.output}${ran.errors}`.trim();
        if (program === standing && said.includes(unknown)) {
            throw new UnopenedError(
                `macOS knows no ${name} on this Mac`,
                `open ${name} once from your Applications folder, or install it if it is not there`,
            );
        }
        throw new Error(
            said === '' ? `${program} ended with the status ${String(ran.exit)}` : said,
        );
    }
}

// value: what opens Spwn for the command that runs here, from its own file, its owner's preferences and the real system.
export function opening({
    env,
    mac,
    own,
    runner,
}: {
    readonly env: readonly string[];
    readonly mac: boolean;
    readonly own: Own & { readonly kernel: { readonly self: { readonly executable: string } } };
    readonly runner: Runner;
}): Opener {
    const { boot, self } = own.kernel;
    return new Opener({
        app: appOf(self.executable, boot),
        env,
        program: openerOf(own, mac),
        runner,
    });
}
