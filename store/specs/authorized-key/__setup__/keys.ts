// value: a public key of a kind as `ssh-keygen` writes it: the kind, then the body, which names the kind first and
// holds thirty-two bytes of key.
export function pub(kind: string): string {
    const body = Buffer.concat([
        length(kind.length),
        Buffer.from(kind),
        length(32),
        Buffer.alloc(32, 7),
    ]);
    return `${kind} ${body.toString('base64')}`;
}

function length(size: number): Buffer {
    const word = Buffer.alloc(4);
    word.writeUInt32BE(size);
    return word;
}
