// invariant: what a dialer's key signs is the format of the link, both keys of the connection (the dialer's, then
// the door's, each as its type and its base64), the challenge and the hello, each behind its length and all behind a
// prefix of their own: a signature made for one hello is never one of anything else the key signs, nor one for
// another door, another dialer or another format, and no two of its parts can be read as one another.
export function proved(held: {
    readonly challenge: Uint8Array;
    readonly dialer: string;
    readonly door: string;
    readonly format: number;
    readonly hello: Uint8Array;
}): Uint8Array {
    const encoder = new TextEncoder();
    const parts = [
        encoder.encode(String(held.format)),
        encoder.encode(held.dialer),
        encoder.encode(held.door),
        held.challenge,
        held.hello,
    ];
    const prefix = encoder.encode('spwn link hello\n');
    const out = new Uint8Array(
        prefix.length + parts.reduce((sum, part) => sum + 4 + part.length, 0),
    );
    out.set(prefix);
    let at = prefix.length;
    for (const part of parts) {
        new DataView(out.buffer).setUint32(at, part.length);
        out.set(part, at + 4);
        at += 4 + part.length;
    }
    return out;
}
