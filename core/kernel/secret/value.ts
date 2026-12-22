// value: the word a withheld secret reads as, on every surface.
export const marker = 'withheld';

// invariant: a secret prints, formats and marshals as the name it was held under, or as the marker with none, never
// in clear; it opens through `reveal` alone, and it is never read from a document. The clear bytes and the name live
// in private fields: a value has no field a printer, an inspector or a serialiser can walk, at any depth. The bytes it
// holds are its own copy, whatever array handed them: a `slice` of a Buffer is a view, which whoever overwrites it
// empties.
export class Value {
    #clear: Uint8Array | undefined;
    #name: string;

    constructor(name = '', plain?: Uint8Array) {
        this.#name = name;
        this.#clear = plain === undefined ? undefined : Uint8Array.from(plain);
    }

    reveal(): Uint8Array | undefined {
        return this.#clear?.slice();
    }

    empty(): boolean {
        return (this.#clear?.length ?? 0) === 0;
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

export function hold(name: string, plain: Uint8Array | undefined): Value {
    return new Value(name, plain);
}
