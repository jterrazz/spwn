type Said = {
    readonly does: string;
    readonly files: readonly string[] | undefined;
    readonly root: boolean;
    readonly run: readonly string[];
    readonly unknown: string;
};

// value: one thing to do on a machine, as a document: the words a person approves, the command that is run once
// approved, and the files it may change. It is built by `writes` or `writesUnknown` and by nothing else: no field of
// it is open, so a step that says nothing of its writes cannot be written.
export class Step {
    readonly #said: Said;

    private constructor(said: Partial<Said> = {}) {
        this.#said = {
            does: said.does ?? '',
            files: said.files === undefined ? undefined : [...said.files],
            root: said.root ?? false,
            run: [...(said.run ?? [])],
            unknown: said.unknown ?? '',
        };
    }

    static writes(does: string, run: readonly string[], files: readonly string[]): Step {
        return new Step({ does, files, run });
    }

    static writesUnknown(does: string, run: readonly string[], why: string): Step {
        return new Step({ does, run, unknown: why });
    }

    // value: the same step, claiming to run as root: a claim the manifest's `needs: sudo` or an admin plan holds.
    asRoot(): Step {
        return new Step({ ...this.#said, root: true });
    }

    does(): string {
        return this.#said.does;
    }

    run(): string[] {
        return [...this.#said.run];
    }

    root(): boolean {
        return this.#said.root;
    }

    files(): string[] {
        return [...(this.#said.files ?? [])];
    }

    unknown(): readonly [why: string, unknown: boolean] {
        return [this.#said.unknown, this.#said.unknown !== ''];
    }

    // invariant: a step that can be run says what it does, runs a command, and, when its writes cannot be said, says
    // why. A step built by neither constructor says nothing, and is refused.
    sound(): Error | undefined {
        if (this.#said.does === '' || this.#said.run.length === 0) {
            return new Error('it says or runs nothing');
        }
        if (this.#said.unknown === '' && this.#said.files === undefined) {
            return new Error('it was built by neither Writes nor WritesUnknown');
        }
        return undefined;
    }
}

// value: a step whose writes are said, each a path from the home of the user it runs as, or from the root at `/`.
export function writes(does: string, run: readonly string[], ...files: readonly string[]): Step {
    return Step.writes(does, run, files);
}

// value: a step whose writes cannot be said, with the reason why, which a plan shows and asks about on its own.
export function writesUnknown(does: string, run: readonly string[], why: string): Step {
    return Step.writesUnknown(does, run, why);
}
