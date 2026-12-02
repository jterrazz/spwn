// value: the word a withheld secret reads as, on every surface.
export const marker = 'withheld';

// invariant: a secret prints, formats and marshals as the name it was held under, or as the marker with none, never
// in clear; it opens through `reveal` alone, and it is never read from a document. The clear bytes and the name live
// in private fields: a value has no field a printer, an inspector or a serialiser can walk, at any depth.
export class Value {
    #clear: Uint8Array | undefined;
    #name: string;

    constructor(name = '', plain: Uint8Array | undefined = undefined) {
        this.#name = name;
        this.#clear = plain?.slice();
    }

    reveal(): Uint8Array | undefined {
        return this.#clear?.slice();
    }

    empty(): boolean {
        return (this.#clear?.length ?? 0) === 0;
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

    // invariant: a document that crossed holds the place of a secret, never one: whatever it says there is read as a
    // value that holds nothing and says the marker, so no byte sent is ever held.
    unmarshalJSON(_raw: string): void {
        this.#forgotten();
    }

    unmarshalText(_raw: string): void {
        this.#forgotten();
    }

    #forgotten(): void {
        this.#clear = undefined;
        this.#name = '';
    }
}

export function hold(name: string, plain: Uint8Array | undefined): Value {
    return new Value(name, plain);
}
