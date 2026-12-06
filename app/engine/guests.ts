import type { Guest } from '@spwn/core';
import { version } from '@spwn/core/kernel/configuration/place';

const summed = '.sha256';
const packed = '.program.zst';
const decoder = new TextDecoder();

// value: a file the build embedded in the program: its name, and its bytes when read.
export type Embedded = { readonly bytes: () => Promise<Uint8Array>; readonly name: string };

// value: `<os>-<arch>`, a name with one dash between two words that are not empty.
function systemOf(name: string): undefined | { readonly arch: string; readonly os: string } {
    const at = name.indexOf('-');
    const os = name.slice(0, at);
    const arch = name.slice(at + 1);
    return at === -1 || os === '' || arch === '' || arch.includes('-') ? undefined : { arch, os };
}

// value: the sum a recorded file names first, in small letters; empty when it names none of 64 hexadecimal digits.
function recordedSum(bytes: Uint8Array): string {
    const first = decoder.decode(bytes).trim().split(/\s+/u)[0] ?? '';
    return /^[0-9a-fA-F]{64}$/u.test(first) ? first.toLowerCase() : '';
}

// value: the turns of the writes: each task runs once every task asked before it ended, whether it failed or not.
type Turns = <T>(task: () => Promise<T>) => Promise<T>;

function turns(): Turns {
    let last: Promise<undefined> = Promise.resolve(undefined);
    return async <T>(task: () => Promise<T>): Promise<T> => {
        const before = last;
        const ended = Promise.withResolvers<undefined>();
        last = ended.promise;
        try {
            await before;
            return await task();
        } finally {
            ended.resolve(undefined);
        }
    };
}

// invariant: a program embedded compressed is unpacked only when it is lent, once its turn among every guest's
// program has come, and held to the sum its build recorded before it is handed: one that does not unpack, or whose
// bytes differ, is refused, so a half-built or swapped program is never written into a machine. It is let go when the
// write it was lent for ends, before the next is unpacked, so at most one program is unpacked at a time, however many
// machines start together (plan amendment 173). Nothing is kept between two loans.
function reader(file: Embedded, name: string, sum: string, turn: Turns): Guest['lend'] {
    return async (use) =>
        await turn(async () => {
            const bytes = Bun.zstdDecompressSync(await file.bytes());
            if (new Bun.CryptoHasher('sha256').update(bytes).digest('hex') !== sum) {
                throw new Error(
                    `the program for ${name} does not hold to the sum its build recorded`,
                );
            }
            return await use(bytes);
        });
}

// invariant: a guest's program is shipped only embedded compressed, `<os>-<arch>.program.zst`, beside the sum the build
// recorded for it unpacked, `<os>-<arch>.sha256`: a program with no sum, a sum that names none, and a name that is not
// `<os>-<arch>` are left out, and a file of another kind the build embedded is no guest's. Only the sums are read here;
// each program stays packed until it is written into a machine (plan amendment 173). A build of the sources ships none.
export async function guests(files: readonly Embedded[]): Promise<readonly Guest[]> {
    const sums = new Map<string, Embedded>();
    for (const file of files) {
        if (file.name.endsWith(summed)) {
            sums.set(file.name.slice(0, -summed.length), file);
        }
    }
    const shippedOnes: Guest[] = [];
    const turn = turns();
    for (const file of files.toSorted((one, other) => (one.name < other.name ? -1 : 1))) {
        if (!file.name.endsWith(packed)) {
            continue;
        }
        const name = file.name.slice(0, -packed.length);
        const system = systemOf(name);
        const recorded = sums.get(name);
        if (system === undefined || recorded === undefined) {
            continue;
        }
        const sum = recordedSum(await recorded.bytes());
        if (sum === '') {
            continue;
        }
        shippedOnes.push({
            arch: system.arch,
            lend: reader(file, name, sum, turn),
            os: system.os,
            sum,
            version,
        });
    }
    return shippedOnes;
}

// value: the files this program embeds, by the names its build gave them; a program run from its sources embeds none.
function carried(): readonly Embedded[] {
    return Bun.embeddedFiles.map((file) => ({
        bytes: async () => await file.bytes(),
        name: String(Reflect.get(file, 'name') ?? ''),
    }));
}

// value: the guest's own programs this build ships, read from the files it embeds and from nothing a caller hands.
export async function shipped(): Promise<readonly Guest[]> {
    return await guests(carried());
}
