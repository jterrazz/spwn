// value: the word a withheld secret reads as, on every surface.
export const marker = 'withheld';

// value: the most a command of a machine is handed on its standard input: the text of a file of 64 KiB read and the one
// written in its place, both in base64, or the body of a script.
export const mostInput = 256 * 1024;

// invariant: a secret prints, formats and marshals as the name it was held under, or as the marker with none, never
// in clear; it opens through `reveal` alone, and it is never read from a document. The clear bytes and the name live
// in private fields: a value has no field a printer, an inspector or a serialiser can walk, at any depth. The bytes it
// holds are its own copy, whatever array handed them: a `slice` of a Buffer is a view, which whoever overwrites it
// empties.
export class Value {
    #clear: Uint8Array | undefined;
    readonly #known: boolean;
    #name: string;

    constructor(name = '', plain?: Uint8Array, shown = false) {
        this.#known = shown;
        this.#name = name;
        this.#clear = plain === undefined ? undefined : Uint8Array.from(plain);
    }

    reveal(): Uint8Array | undefined {
        return this.#clear?.slice();
    }

    empty(): boolean {
        return (this.#clear?.length ?? 0) === 0;
    }

    size(): number {
        return this.#clear?.length ?? 0;
    }

    // value: whether its mark (`markedBy`) is the same once the engine started again: never for a secret.
    lasting(): boolean {
        return this.#known || this.empty();
    }

    // value: the end of a secret: its bytes are overwritten, and it holds nothing after. A copy `reveal` handed out is
    // for whoever asked it to overwrite.
    wipe(): void {
        this.#clear?.fill(0);
        this.#clear = undefined;
    }

    toString(): string {
        return this.#name === '' ? marker : this.#name;
    }

    goString(): string {
        return `secret.Value(${JSON.stringify(this.toString())})`;
    }

    toJSON(): string {
        return this.toString();
    }

    [Symbol.toPrimitive](): string {
        return this.toString();
    }

    [Symbol.for('nodejs.util.inspect.custom')](): string {
        return this.goString();
    }

    unmarshalJSON(_raw: string): void {
        this.#forgotten();
    }

    unmarshalText(_raw: string): void {
        this.#forgotten();
    }

    // invariant: a document that crossed holds the place of a secret, never one: whatever it says there is read as a
    // value that holds nothing and says the marker, so no byte sent is ever held.
    #forgotten(): void {
        this.wipe();
        this.#name = '';
    }
}

// value: an input that is no secret, since a person is shown it whole beside the command.
export function known(plain: Uint8Array): Value {
    return new Value('', plain, true);
}

const none = new Uint8Array();

// value: whether two commands are handed the same input, none and an empty one alike.
export function sameInput(one: undefined | Value, other: undefined | Value): boolean {
    const [mine = none, theirs = none] = [one?.reveal(), other?.reveal()];
    return mine.length === theirs.length && mine.every((byte, at) => byte === theirs[at]);
}

// value: whether a digest over those inputs ends with the engine that gave it.
export function ending(inputs: readonly (undefined | Value)[]): boolean {
    return inputs.some((one) => one?.lasting() === false);
}

// value: the words of a command as a person reads them, saying that it is handed an input, never what it holds.
export function givenPrivately(words: string, input: undefined | Value): string {
    return input === undefined || input.empty() ? words : `${words} (its input given privately)`;
}

export function hold(name: string, plain: Uint8Array | undefined): Value {
    return new Value(name, plain);
}
