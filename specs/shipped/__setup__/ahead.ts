const mark = '// @bun @bytecode';

function marks(bytes: Uint8Array): number {
    const held = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let found = 0;
    for (let at = held.indexOf(mark); at !== -1; at = held.indexOf(mark, at + 1)) {
        found += 1;
    }
    return found;
}

// invariant: Bun starts a program from its source, in silence, when it holds no bytecode, so a program built to start
// from bytecode is passed only once it holds a module marked so, which its bare runtime does not, whatever system it is
// for. That its runtime then takes it is not seen here, and the check says so.
export function carried(
    program: string,
    bytes: Uint8Array,
    runtime: Uint8Array,
): readonly string[] {
    return marks(bytes) > marks(runtime)
        ? []
        : [`refused: ${program} holds no bytecode, so it would start from its source, slower`];
}
