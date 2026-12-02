// value: the word a withheld secret reads as, on every surface.
export const marker = 'withheld';

// invariant: the clear bytes and the name of a value live in these maps, keyed by the value, never on it: a value
// has no field a printer, an inspector or a serialiser can walk, at any depth.
const clear = new WeakMap<Value, Uint8Array>();
const names = new WeakMap<Value, string>();

// invariant: a secret prints, formats and marshals as the name it was held under, or as the marker with none, never
// in clear; it opens through `reveal` alone, and it is never read from a document.
export class Value {
    reveal(): Uint8Array | undefined {
        const held = clear.get(this);
        return held === undefined ? undefined : held.slice();
    }

    empty(): boolean {
        return (clear.get(this)?.length ?? 0) === 0;
    }

    toString(): string {
        const name = names.get(this) ?? '';
        return name === '' ? marker : name;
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
        clear.delete(this);
        names.delete(this);
    }

    unmarshalText(_raw: string): void {
        clear.delete(this);
        names.delete(this);
    }
}

export function hold(name: string, plain: Uint8Array | undefined): Value {
    const value = new Value();
    names.set(value, name);
    if (plain !== undefined) {
        clear.set(value, plain.slice());
    }
    return value;
}
