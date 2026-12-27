import type { Context } from '../../../../kernel/confirmation/context.ts';
import { noGit, ownGit } from '../../contract/chosen.ts';
import type { Marked } from '../../contract/git.ts';
import type { Command, Ending, Ran, Runner } from '../../contract/local.ts';

export const errNoGit = new Error(noGit);

// value: the git a script that runs as the person takes, by its path, then the word that says the only one is Apple's
// stand-in, then the folder of the developer tools, when it was asked for.
const asked = [...ownGit, `printf '%s\\n%s\\n%s\\n' "$git" "$stub" "$tools"`].join('\n');

// value: the git of Apple's developer tools, and the link that says which folder they are in once their owner moved
// them.
const system = '/usr/bin/git';
const moved = '/var/db/xcode_select_link';

type Choice = { readonly git: string; readonly marks: string; readonly on: readonly string[] };

// invariant: on a Mac, git is chosen as every script of Spwn chooses it, and the choice is held before each run, since
// the developer tools can be removed while the engine lives: it stands while that git, the folder of the tools and the
// link that names it are as they were, looked at with no program, and is made again otherwise, or before each run when
// no mark is handed. It is the system's, or Homebrew's by its full path when the system's is the stand-in
// that opens Apple's install window, which is never run. With neither, nothing runs and the run ends on errNoGit. Any
// other program, and git on any other system, runs as it was asked.
export class Chosen implements Runner {
    readonly #choices = new Map<string, Choice>();
    readonly #mark: Marked | undefined;
    readonly #runner: Runner;

    constructor(runner: Runner, mark?: Marked) {
        this.#mark = mark;
        this.#runner = runner;
    }

    async signalled(leader: number, signal: Ending): Promise<void> {
        await this.#runner.signalled?.(leader, signal);
    }

    async run(context: Context, command: Command): Promise<Ran> {
        if (command.program !== 'git') {
            return await this.#runner.run(context, command);
        }
        const git = await this.#git(context, command);
        return await this.#runner.run(context, git === '' ? command : { ...command, program: git });
    }

    async #git(context: Context, command: Command): Promise<string> {
        const env = (command.env ?? []).filter((one) => one.startsWith('PATH='));
        const searched = env.join('\n');
        const kept = this.#choices.get(searched);
        if (kept !== undefined && (await this.#marks(kept.on)) === kept.marks) {
            return kept.git;
        }
        this.#choices.delete(searched);
        const ran = await this.#runner.run(context, {
            args: ['-c', asked],
            env,
            program: '/bin/sh',
        });
        const [git = '', stub = '', tools = ''] = ran.output.split('\n');
        if (git === '' && stub !== '') {
            throw errNoGit;
        }
        const on = git === system ? [git, tools, moved] : [git];
        const marks = await this.#marks(on);
        if (marks !== undefined) {
            this.#choices.set(searched, { git, marks, on });
        }
        return git;
    }

    // value: the marks of the places a choice stands on, none when its git or the folder of its tools is not there; the
    // link is there only on a Mac whose owner moved the tools.
    async #marks(on: readonly string[]): Promise<string | undefined> {
        const mark = this.#mark;
        if (mark === undefined || on.includes('')) {
            return undefined;
        }
        const marks = await Promise.all(on.map(async (one) => await mark(one)));
        return marks.some((one, at) => one === undefined && on[at] !== moved)
            ? undefined
            : marks.join(' ');
    }
}
