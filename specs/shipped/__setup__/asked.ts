import { mapped, systemOf } from './mapped.ts';
import type { Mapped } from './mapped.ts';

// value: how many times the runtime of Bun 1.5.0 asks its environment for each name, a name standing for every one it
// begins, by the system it is for; and the one loop that reads the options of its JavaScript core. They are the names
// its source keeps from being read where it is built with its environment locked (`is_never_read` in
// `src/bun_core/util.rs`), which the Bun that is released is not, with the two folders it takes compiled code from, and
// those a person never needs that stop a program, name an option of its JavaScript core the older way (`JSC_`), open a
// channel to whoever started it or count its processors.
const asks = [
    { linux: 4, macos: 4, name: 'BUN_AOT_' },
    { linux: 2, macos: 2, name: 'BUN_BE_BUN' },
    { linux: 5, macos: 5, name: 'BUN_BYTECODE_' },
    { linux: 2, macos: 2, name: 'BUN_CRASH_REPORT_URL' },
    { linux: 8, macos: 7, name: 'BUN_DEBUG' },
    { linux: 1, macos: 1, name: 'BUN_DESTRUCT_VM_ON_EXIT' },
    { linux: 4, macos: 4, name: 'BUN_FEATURE_FLAG_INTERNAL_FOR_TESTING' },
    { linux: 5, macos: 5, name: 'BUN_INSPECT' },
    { linux: 0, macos: 1, name: 'BUN_INSTRUMENTS' },
    { linux: 1, macos: 0, name: 'BUN_INTERNAL_NAPI_FORCE_MUSL_CHECK' },
    { linux: 0, macos: 1, name: 'BUN_INTERNAL_WEBVIEW_HOST' },
    { linux: 1, macos: 1, name: 'BUN_JSC_' },
    { linux: 3, macos: 3, name: 'BUN_OPTIONS' },
    { linux: 2, macos: 3, name: 'BUN_RUNTIME_TRANSPILER_CACHE_PATH' },
    { linux: 1, macos: 1, name: 'BUN_TCC_OPTIONS' },
    { linux: 1, macos: 1, name: 'BUN_THREADPOOL_STATS' },
    { linux: 1, macos: 0, name: 'BUN_TRACE' },
    { linux: 1, macos: 1, name: 'BUN_WATCHER_TRACE' },
    { linux: 34, macos: 34, name: 'JSC_' },
    { linux: 6, macos: 6, name: 'NODE_CHANNEL_FD' },
    { linux: 4, macos: 4, name: 'NODE_COMPILE_CACHE' },
    { linux: 1, macos: 1, name: 'WTF_numberOfProcessorCores' },
] as const;
const loops = 1;
type Name = (typeof asks)[number]['name'];

const family = [...Buffer.from('BUN_JSC_')];
// value: `mov x0, xzr`, the answer of a question that found nothing.
const nothing = 0xaa_1f_03_e0;
// value: a number no byte of a name equals.
const never = 0x1_00;

// value: where in a program its environment is asked for a name, and where the loop over the options begins.
type Asked = { readonly loops: readonly number[]; readonly of: ReadonlyMap<string, number[]> };

function signed(value: number, bits: number): number {
    return value >= 2 ** (bits - 1) ? value - 2 ** bits : value;
}

// value: some bits of an instruction, as a number.
const bits = (word: number, from: number, count: number): number =>
    Math.floor(word / 2 ** from) % 2 ** count;

// value: the kinds of instruction read here, each by the bits that make it one.
const compares = (word: number): boolean => bits(word, 22, 10) === 452 && bits(word, 0, 5) === 31;
const compared = (word: number): number => bits(word, 10, 12);
const pages = (word: number): boolean => bits(word, 24, 5) === 16 && bits(word, 31, 1) === 1;
const adds = (word: number, held: number): boolean =>
    bits(word, 22, 10) === 580 && bits(word, 0, 10) === held * 33;
// value: `mov x0, xN`, which hands a call the address another register holds.
const hands = (word: number, held: number): boolean => word === 0xaa_00_03_e0 + held * 2 ** 16;
const calls = (word: number): boolean => bits(word, 26, 6) === 37;

// value: the address an `adrp x0` makes with the `add x0, x0` after it, and how far from it the call given it is: the
// next instruction, or one of the two after when what stands between has nothing to do with it. An address made in
// another register is read when the next instruction hands it over, right before the call. A question struck is none,
// whatever is called after it.
function named(
    words: Uint32Array,
    at: number,
    pc: number,
): undefined | { readonly address: number; readonly call: number } {
    const [page = 0, add = 0, ...after] = words.subarray(at, at + 5);
    const register = bits(page, 0, 5);
    const call = after.findIndex((word) => calls(word) || word === nothing);
    const handed = register === 0 || (call === 1 && hands(after[0] ?? 0, register));
    if (!adds(add, register) || !handed || call === -1 || after[call] === nothing) {
        return undefined;
    }
    const away = signed(bits(page, 5, 19) * 4 + bits(page, 29, 2), 21);
    return { address: pc - (pc % 4096) + away * 4096 + compared(add), call: call + 2 };
}

// value: whether the options' prefix is compared letter by letter from a place on, within eighty instructions.
function reads(words: Uint32Array, at: number): boolean {
    let next = 0;
    for (const word of words.subarray(at, at + 80)) {
        if (compares(word) && compared(word) === family[next]) {
            next += 1;
        }
    }
    return next === family.length;
}

function nameAt(held: Buffer, parts: readonly Mapped[], address: number): Name | undefined {
    const part = parts.find((one) => address >= one.address && address < one.address + one.size);
    if (part === undefined) {
        return undefined;
    }
    // value: a name struck has lost its first letter alone; what a system is asked for ends with NUL, a message does not.
    const from = address - part.address + part.from + 1;
    const whole = held.toString('latin1', from, held.indexOf(0, from));
    return /^\w+$/u.test(whole)
        ? asks.find(({ name }) => whole.startsWith(name.slice(1)))?.name
        : undefined;
}

export function asked(held: Buffer): Asked {
    const of = new Map<string, number[]>(asks.map(({ name }) => [name, []]));
    const found: number[] = [];
    const parts = mapped(held);
    for (const part of parts) {
        const words = new Uint32Array(Math.floor(part.size / 4));
        held.copy(new Uint8Array(words.buffer), 0, part.from);
        for (let at = 0; at < words.length; at += 1) {
            const word = words[at] ?? 0;
            if (compares(word) && compared(word) === family[0] && reads(words, at)) {
                found.push(part.from + at * 4);
            }
            const question = pages(word) ? named(words, at, part.address + at * 4) : undefined;
            const name = question === undefined ? undefined : nameAt(held, parts, question.address);
            if (question !== undefined && name !== undefined) {
                of.get(name)?.push(part.from + (at + question.call) * 4);
            }
        }
    }
    return { loops: found, of };
}

// invariant: a runtime is made to ask its environment for none of these names, and its loop over the options of its
// JavaScript core to take none: each question is answered nothing in its place, and the loop
// compares a letter with a number no letter is. A runtime where any is not found as many times as it was read to be is
// refused, and nothing of it is used.
export function silenced(held: Buffer): readonly string[] {
    const { loops: ran, of } = asked(held);
    const system = systemOf(held);
    const counts = [
        ...asks.map((one) => [one.name, of.get(one.name)?.length ?? 0, one[system]] as const),
        ['its options', ran.length, loops] as const,
    ];
    const refused = counts
        .filter(([, found, read]) => found !== read)
        .map(
            ([name, found, read]) =>
                `refused: this Bun reads ${name} in ${String(found)} places and not ${String(read)}, so the runtime is not the one that was read: read its source again, and write what it asks in specs/shipped/__setup__/asked.ts`,
        );
    if (refused.length > 0) {
        return refused;
    }
    for (const at of [...of.values()].flat()) {
        held.writeUInt32LE(nothing, at);
    }
    for (const at of ran) {
        const word = held.readUInt32LE(at);
        held.writeUInt32LE(word + (never - compared(word)) * 2 ** 10, at);
    }
    return [];
}

// value: what a program still asks of its environment, in words.
export function asking(held: Buffer): readonly string[] {
    const { loops: ran, of } = asked(held);
    return [
        ...[...of].filter(([, places]) => places.length > 0).map(([name]) => name),
        ...(ran.length > 0 ? ['the options of its runtime'] : []),
    ];
}
