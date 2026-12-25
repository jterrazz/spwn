// value: the switches of Bun 1.5.0 that run a file, or open a debugger, inside a program `bun build --compile` made,
// before a line of the program's own: each a name of the environment its runtime reads (`src/bun_core/env_var.rs` of
// its source). `BUN_INSPECT` is also the start of `BUN_INSPECT_CONNECT_TO`, `BUN_INSPECT_NOTIFY` and
// `BUN_INSPECT_PRELOAD`.
export const switches = ['BUN_BE_BUN', 'BUN_OPTIONS', 'BUN_INSPECT'] as const;

function places(bytes: Buffer, name: string): readonly number[] {
    const found: number[] = [];
    for (let at = bytes.indexOf(name); at !== -1; at = bytes.indexOf(name, at + 1)) {
        found.push(at);
    }
    return found;
}

// value: whether a place is in the JavaScript of a built-in module, which reads the switch off an object (`env.NAME`)
// or writes it in one (`NAME: "1"`), and not in the native code, which asks the system for it.
function written(bytes: Buffer, at: number, name: string): boolean {
    return (
        bytes.subarray(Math.max(0, at - 4), at).equals(Buffer.from('env.')) ||
        bytes.subarray(at + name.length, at + name.length + 3).equals(Buffer.from(': "'))
    );
}

// invariant: a runtime is struck by writing NUL over the first byte of each place its native code names a switch, so the
// name it then asks the environment for is one no variable can carry, and its length is the one it had. In the source of
// a built-in module that byte is `_` instead: JavaScript refuses a NUL there, and the module only passes the name on to
// a program it starts, whose native code no longer asks for it. A runtime that names a switch nowhere is refused: its Bun reads that switch under another name, or not at all, and which is unknown until
// its source is read.
export function struck(runtime: Uint8Array): {
    readonly refused: readonly string[];
    readonly runtime: Uint8Array;
} {
    const copy = Buffer.from(runtime);
    const refused: string[] = [];
    for (const name of switches) {
        const found = places(copy, name);
        if (found.length === 0) {
            refused.push(
                `refused: this Bun names no ${name}, so whether it reads that switch under another name is unknown: read the names of the environment its source declares, and write its switches in specs/shipped/__setup__/struck.ts`,
            );
        }
        for (const at of found) {
            copy.write(written(copy, at, name) ? '_' : '\0', at);
        }
    }
    return { refused, runtime: copy };
}

// invariant: a program about to be shipped names no switch: it was built from a runtime struck of them.
export function open(program: string, bytes: Uint8Array): readonly string[] {
    const held = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return switches
        .filter((name) => held.includes(name))
        .map(
            (name) =>
                `refused: ${program} names ${name}, a switch of Bun that runs a file inside the program before its own code: no shipped program is built from a runtime that reads it`,
        );
}
