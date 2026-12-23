import { known, mostInput } from '../secret/value.ts';
import type { Value } from '../secret/value.ts';

type Said = {
    readonly about: string;
    readonly does: string;
    readonly files: readonly string[] | undefined;
    readonly input: undefined | Value;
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
            about: said.about ?? '',
            does: said.does ?? '',
            files: said.files === undefined ? undefined : [...said.files],
            input: said.input,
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

    // value: the same step, claiming to run as root: a claim the manifest's `sudo: true` or an admin plan holds.
    asRoot(): Step {
        return new Step({ ...this.#said, root: true });
    }

    // value: the same step, its command handed that on its standard input: a secret it needs travels there, never in
    // its words, which other programs of the machine read. A step's words never say it, and no document holds it.
    given(input: Value): Step {
        return new Step({ ...this.#said, input });
    }

    // value: the same step, its command handed a text a person wrote and can read again, which its words must not hold.
    handed(text: string): Step {
        return this.given(known(new TextEncoder().encode(text)));
    }

    // value: the same step, said in other words.
    saying(does: string): Step {
        return new Step({ ...this.#said, does });
    }

    // value: the same step, said to be about one item of its key, which neither its words nor its digest say.
    of(item: string): Step {
        return new Step({ ...this.#said, about: item });
    }

    about(): string {
        return this.#said.about;
    }

    does(): string {
        return this.#said.does;
    }

    run(): string[] {
        return [...this.#said.run];
    }

    input(): undefined | Value {
        return this.#said.input;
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
        if ((this.#said.input?.size() ?? 0) > mostInput) {
            return new Error(
                `its input is past the ${String(mostInput)} bytes a command is handed`,
            );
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
