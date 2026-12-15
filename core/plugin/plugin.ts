import type { Step } from '../kernel/step/step.ts';
import type { Block } from './block.ts';

// value: the number this API says of itself. No document carries it: a manifest says its kind, and is read by the one
// description, `Document`.
export const api = 14;

// value: one thing to do on a machine, as a document: the words a person approves, the command the core runs, and the
// files it may change. It is built by `writes` alone: a step of an effect always says its writes.
export type { Step } from '../kernel/step/step.ts';

// value: a step that changes the files named, each a path from the home of the user it runs as, or from the root when
// it opens with `/`; none named is a step that changes no file.
export { writes } from '../kernel/step/step.ts';

// value: the one step that restarts a process of the closed list once a default is written, and how a step is known for
// one.
export { restartOf, restarts } from './restart.ts';
export type { Restart } from './restart.ts';

const named = /^[a-z][a-z0-9-]*$/u;

// invariant: a step of an effect is sound and says its writes: the writes of a step an effect cannot say are refused,
// since the proof of the effect could not hold it to them.
export function said(given: Step): Error | undefined {
    const unsound = given.sound();
    if (unsound !== undefined) {
        return unsound;
    }
    const [why, unknown] = given.unknown();
    return unknown
        ? new Error(
              `it cannot say what it writes (${why}), and a step of an effect says every file it changes`,
          )
        : undefined;
}

// value: what a plugin of the store does that its document cannot say: the steps a value takes, and the steps that
// take it back; or, for a setting that is lines of a file, the marked blocks a value keeps there. It answers steps and
// blocks and runs none; it holds no state, and is named after the setting it applies. The files it may change are
// those its steps say, and the proof of the effect refuses one that changes any other.
export class Effect {
    // invariant: lowercase letters, digits and dashes, and the name of the setting it applies.
    readonly name: string;
    // invariant: one sentence.
    readonly summary: string;
    // value: the steps that bring a machine to a value; a value it does not take is refused in a sentence.
    readonly set: ((value: string) => readonly Step[]) | undefined;
    // invariant: never empty beside `set`: the steps that take the setting back, whatever value it had.
    readonly undo: readonly Step[];
    // value: the blocks a value keeps in files of the home, written by the core through the door of the files and
    // taken back by it; a value it does not take is refused in a sentence. An effect has `set` or `blocks`, never both.
    readonly blocks: ((value: string) => readonly Block[]) | undefined;

    constructor(given: {
        readonly blocks?: (value: string) => readonly Block[];
        readonly name?: string;
        readonly set?: (value: string) => readonly Step[];
        readonly summary?: string;
        readonly undo?: readonly Step[];
    }) {
        this.name = given.name ?? '';
        this.summary = given.summary ?? '';
        this.set = given.set;
        this.undo = [...(given.undo ?? [])];
        this.blocks = given.blocks;
    }

    // invariant: an effect that can be held has a name, and either a way to set a value and its taking back, each step
    // of which says what it does, runs a command and says the files it may change, or the blocks a value keeps.
    sound(): Error | undefined {
        if (!named.test(this.name)) {
            return new Error('its name is not lowercase letters, digits and dashes');
        }
        if (this.blocks !== undefined) {
            return this.#blocked();
        }
        if (this.set === undefined) {
            return new Error('it sets nothing');
        }
        if (this.undo.length === 0) {
            return new Error('it has no undo: every effect has its taking back');
        }
        for (const [at, given] of this.undo.entries()) {
            const refused = said(given);
            if (refused !== undefined) {
                return new Error(`its undo, step ${String(at + 1)}: ${refused.message}`, {
                    cause: refused,
                });
            }
        }
        return undefined;
    }

    // invariant: an effect of blocks sets by no step, and the core takes back the blocks it wrote.
    #blocked(): Error | undefined {
        if (this.set !== undefined) {
            return new Error('it sets by steps and by blocks: an effect is one or the other');
        }
        return this.undo.length > 0
            ? new Error('it takes blocks back by steps: the core takes back the blocks it wrote')
            : undefined;
    }
}
