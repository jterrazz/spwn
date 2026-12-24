import type { Context } from '../../../../kernel/confirmation/context.ts';
import { noGit, ownGit } from '../../contract/chosen.ts';
import type { Command, Ending, Ran, Runner } from '../../contract/local.ts';

export const errNoGit = new Error(noGit);

// value: the git a script that runs as the person takes, by its path, then the word that says the only one is Apple's
// stand-in.
const asked = [...ownGit, `printf '%s\\n%s\\n' "$git" "$stub"`].join('\n');

// invariant: on a Mac, git is chosen before each run as every script of Spwn chooses it, since the developer tools can
// be removed while the engine lives: the system's, or Homebrew's by its full path when the system's is the stand-in
// that opens Apple's install window, which is never run. With neither, nothing runs and the run ends on errNoGit. Any
// other program, and git on any other system, runs as it was asked.
export class Chosen implements Runner {
    readonly #runner: Runner;

    constructor(runner: Runner) {
        this.#runner = runner;
    }

    async signalled(leader: number, signal: Ending): Promise<void> {
        await this.#runner.signalled?.(leader, signal);
    }

    async run(context: Context, command: Command): Promise<Ran> {
        if (command.program !== 'git') {
            return await this.#runner.run(context, command);
        }
        const ran = await this.#runner.run(context, {
            args: ['-c', asked],
            env: (command.env ?? []).filter((one) => one.startsWith('PATH=')),
            program: '/bin/sh',
        });
        const [git = '', stub = ''] = ran.output.split('\n');
        if (git === '' && stub !== '') {
            throw errNoGit;
        }
        return await this.#runner.run(context, git === '' ? command : { ...command, program: git });
    }
}
