// value: one thing to do on a machine, as a document: the words a person approves, the command that is run once
// approved, and the files it may change. It is built by `writes` or `writesUnknown` and by nothing else: no field of
// it is open, so a step that says nothing of its writes cannot be written.
export class Step {
    readonly #does: string;
    readonly #run: readonly string[];
    readonly #root: boolean;
    readonly #files: readonly string[] | undefined;
    readonly #unknown: string;

    private constructor(
        does = '',
        run: readonly string[] = [],
        files: readonly string[] | undefined = undefined,
        unknown = '',
        root = false,
    ) {
        this.#does = does;
        this.#run = [...run];
        this.#files = files === undefined ? undefined : [...files];
        this.#unknown = unknown;
        this.#root = root;
    }

    // value: a step whose writes are said: every file the command may change, each a path from the home of the user it
    // runs as, or from the root when it opens with `/`. None named is a step that changes no file.
    static writes(does: string, run: readonly string[], ...files: readonly string[]): Step {
        return new Step(does, run, files);
    }

    // value: a step whose writes cannot be said, with the reason why, which a plan shows and asks about on its own.
    static writesUnknown(does: string, run: readonly string[], why: string): Step {
        return new Step(does, run, undefined, why);
    }

    // value: the same step, claiming to be an admin step, which runs as root. A claim alone grants nothing: it holds
    // only where the manifest of its plugin says `needs: sudo`, or in a plan an extension declares in `Admin`, which
    // the engine alone runs, and is refused everywhere else.
    asRoot(): Step {
        return new Step(this.#does, this.#run, this.#files, this.#unknown, true);
    }

    does(): string {
        return this.#does;
    }

    run(): string[] {
        return [...this.#run];
    }

    root(): boolean {
        return this.#root;
    }

    files(): string[] {
        return [...(this.#files ?? [])];
    }

    unknown(): readonly [why: string, unknown: boolean] {
        return [this.#unknown, this.#unknown !== ''];
    }

    // invariant: a step that can be run says what it does, runs a command, and, when its writes cannot be said, says
    // why. A step built by neither constructor says nothing, and is refused.
    sound(): Error | undefined {
        if (this.#does === '' || this.#run.length === 0) {
            return new Error('it says or runs nothing');
        }
        if (this.#unknown === '' && this.#files === undefined) {
            return new Error('it was built by neither Writes nor WritesUnknown');
        }
        return undefined;
    }
}

export const { writes, writesUnknown } = Step;
