import { asking, silenced } from './asked.ts';

// value: the switches of Bun 1.5.0 that run or write a file, open a debugger, or print what a program asks of the
// network, inside a program `bun build --compile` made, before or after the lines of the program's own: each a name of
// the environment its runtime reads (`src/bun_core/env_var.rs` of its source). The last three are looked up in a copy
// of the environment, never asked of the system one by one, so their names are all there is to strike. `BUN_INSPECT` is
// also the start of `BUN_INSPECT_CONNECT_TO`, `BUN_INSPECT_NOTIFY` and `BUN_INSPECT_PRELOAD`, and `BUN_AOT_` and
// `BUN_BYTECODE_` of those that write or say where the program's code is.
export const switches = [
    'BUN_BE_BUN',
    'BUN_OPTIONS',
    'BUN_INSPECT',
    'BUN_AOT_',
    'BUN_BYTECODE_',
    'BUN_CONFIG_MAX_HTTP_REQUESTS',
    'BUN_CONFIG_VERBOSE_FETCH',
    'NODE_REDIRECT_WARNINGS',
] as const;

type Struck = { readonly refused: readonly string[]; readonly runtime: Buffer };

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

// invariant: a runtime neither names a switch nor asks its environment for one, or for its options.
export function struck(runtime: Uint8Array): Struck {
    const { refused, runtime: copy } = renamed(runtime);
    return { refused: [...refused, ...silenced(copy)], runtime: copy };
}

// invariant: the first byte of each place the native code of a runtime names a switch is NUL, its length the one it had.
// In the source of a built-in module that byte is `_` instead: JavaScript refuses a NUL there, and the module only passes
// the name on to a program it starts, whose native code no longer asks for it. A runtime that names a switch nowhere is
// refused: its Bun reads that switch under another name, or not at all, and which is unknown until its source is read.
export function renamed(runtime: Uint8Array): Struck {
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

// invariant: a program about to be shipped names no switch and asks its environment for none, nor for the options of its
// runtime: it was built from a runtime struck of them.
export function open(program: string, bytes: Uint8Array): readonly string[] {
    const held = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return [
        ...switches
            .filter((name) => held.includes(name))
            .map(
                (name) =>
                    `refused: ${program} names ${name}, a switch of Bun that changes what the program does, writes or says: no shipped program is built from a runtime that reads it`,
            ),
        ...asking(held).map(
            (name) =>
                `refused: ${program} still takes ${name} from its environment: no shipped program is built from a runtime that does`,
        ),
    ];
}
