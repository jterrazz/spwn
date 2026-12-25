import { createHash } from 'node:crypto';
import {
    chmodSync,
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    renameSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Said, Shell } from '../../../internal/application/gateway/guest.ts';
import { entered } from '../../../internal/domain/archive.ts';
import { remover, seeker, sweeper } from '../../../internal/domain/leftovers.ts';
import { joinedBytes, tarred } from './tarred.ts';

// value: the bytes one read of a guest's file answers, as `dd bs=524288` reads them.
const part = 512 * 1024;

// value: the name an engine gives what its copies run in a machine.
const mark = /^[0-9a-f]{24}$/u;

const encoder = new TextEncoder();

function said(exit: number, output = '', errors = ''): Said {
    return { errors, exit, output: encoder.encode(output) };
}

function unpacked(into: string, archive: Uint8Array): void {
    const modes: [string, number][] = [];
    entered(archive, {
        file: (name, bytes, mode) => {
            writeFileSync(join(into, name), bytes, { mode });
        },
        folder: (name, mode) => {
            mkdirSync(join(into, name), { recursive: true });
            modes.push([join(into, name), mode]);
        },
    });
    for (const [at, mode] of modes) {
        chmodSync(at, mode);
    }
}

function there(at: string): ReturnType<typeof lstatSync> | undefined {
    try {
        return lstatSync(at);
    } catch {
        return undefined;
    }
}

// value: one write a copy asks of a guest: where, under what name, keeping what is there or replacing it, a folder or
// a file, its bytes and its bits of permission.
type Write = {
    readonly at: string;
    readonly bytes: Uint8Array;
    readonly folder: boolean;
    readonly keep: boolean;
    readonly mode: number;
    readonly name: string;
};

function landedNew(at: string, write: Write): void {
    if (write.folder) {
        mkdirSync(at);
        unpacked(at, write.bytes);
        chmodSync(at, write.mode);
        return;
    }
    writeFileSync(at, write.bytes, { flag: 'wx' });
    chmodSync(at, write.mode);
}

// value: what came landed beside the name first, then put in its place, what was there moved aside and taken away.
function replaced(at: string, write: Write): void {
    const held = there(at);
    const aside = mkdtempSync(join(dirname(at), '.spwn-copy.'));
    try {
        const landing = join(aside, 'new');
        landedNew(landing, {
            ...write,
            mode: !write.folder && held?.isFile() === true ? Number(held.mode) : write.mode,
        });
        if (held !== undefined && (write.folder || !held.isFile())) {
            renameSync(at, join(aside, 'old'));
        }
        renameSync(landing, at);
    } finally {
        rmSync(aside, { force: true, recursive: true });
    }
}

type Input = AsyncIterable<Uint8Array> | Uint8Array;

// value: what a command is handed on its input, whole.
async function gathered(input: Input | undefined): Promise<Uint8Array> {
    if (input === undefined || input instanceof Uint8Array) {
        return input ?? new Uint8Array();
    }
    const parts: Uint8Array[] = [];
    for await (const one of input) {
        parts.push(one);
    }
    return joinedBytes(parts);
}

function summed(bytes: Uint8Array): string {
    return createHash('sha256').update(bytes).digest('hex');
}

// value: what the packer says of a file: its size, its sum and its bits of permission.
function told(at: string): string {
    const bytes = readFileSync(at);
    const mode = (lstatSync(at).mode % 0o1000).toString(8).padStart(3, '0');
    return `${String(bytes.length)} ${summed(bytes)} ${mode}`;
}

// value: a guest's sshd as the proofs stand it, a folder its user's home: the scripts a copy sends answered here as a
// shell of Linux answers them, told apart by the words they are handed, each path handed as a parameter of the script
// and never written into it; the scripts themselves are proved against a real sshd by the sshd story,
// `specs/adapters/sshd`. Every command it was handed is kept, word by word.
export class Sshd implements Shell {
    readonly asked: (readonly string[])[] = [];
    readonly home: string;
    readonly #scratch: string;

    constructor(home: string, scratch: string) {
        this.home = home;
        this.#scratch = scratch;
    }

    async close(): Promise<void> {
        await Promise.resolve();
    }

    async run(_context: Context, words: readonly string[], input?: Input): Promise<Said> {
        this.asked.push([...words]);
        if (words[2] === remover) {
            rmSync(words[4] ?? '', { force: true, recursive: true });
            return await Promise.resolve(said(0));
        }
        if (words[2] === sweeper || words[2] === seeker) {
            return said(0);
        }
        if (words.length < 5 || words[0] !== 'sh' || words[1] !== '-c' || words[3] !== 'sh') {
            throw new Error('this guest answers the scripts of a copy alone');
        }
        return this.#script(words.slice(4), await gathered(input));
    }

    #script(parameters: readonly string[], bytes: Uint8Array): Said {
        const [path = '', name = '', ...rest] = parameters;
        const at = this.#placed(path);
        if (rest.length === 0) {
            return this.#read(at, Number(name));
        }
        if (rest.length === 2 && mark.test(name)) {
            return this.#packed(at);
        }
        if (rest.length === 8 && mark.test(rest[5] ?? '')) {
            const [keep, kind, size, sum, mode] = rest;
            if (String(bytes.length) !== size || summed(bytes) !== sum) {
                return said(1, '', `only ${String(bytes.length)} of ${String(size)} bytes came`);
            }
            return this.#written({
                at,
                bytes,
                folder: kind === 'folder',
                keep: keep === 'keep',
                mode: Number.parseInt(String(mode), 8),
                name,
            });
        }
        throw new Error('no script of a copy is handed these words');
    }

    #placed(path: string): string {
        if (path === '.' || path === '') {
            return this.home;
        }
        if (path.startsWith('./')) {
            return `${this.home}/${path.slice(2)}`;
        }
        return path.startsWith('/') ? path : `${this.home}/${path}`;
    }

    #packed(at: string): Said {
        const held = there(at);
        if (held?.isFile() === true) {
            return said(23, told(at));
        }
        if (held?.isDirectory() !== true) {
            return said(20);
        }
        const folder = mkdtempSync(join(this.#scratch, 'guest-archive-'));
        const file = join(folder, 'archive');
        writeFileSync(file, tarred(at));
        return said(0, `${told(file)} ${folder}`);
    }

    #read(at: string, number: number): Said {
        if (there(at)?.isFile() !== true) {
            return said(20);
        }
        const data = readFileSync(at);
        return {
            errors: '',
            exit: 0,
            output: new Uint8Array(data.subarray(number * part, (number + 1) * part)),
        };
    }

    #written(write: Write): Said {
        const at =
            there(write.at)?.isDirectory() === true
                ? `${write.at.replace(/\/$/u, '')}/${write.name}`
                : write.at;
        const spoken = at.startsWith(`${this.home}/`) ? at.slice(this.home.length + 1) : at;
        if (write.keep && there(at) !== undefined) {
            return said(21, spoken);
        }
        try {
            if (write.folder) {
                mkdirSync(dirname(at), { recursive: true });
            }
            if (write.keep) {
                landedNew(at, write);
            } else {
                replaced(at, write);
            }
            return said(0, spoken);
        } catch (error) {
            return said(1, '', error instanceof Error ? error.message : String(error));
        }
    }
}

// value: a guest's `df`, as a disk with 1 TiB free, so no proof reads the disk of the computer that runs it.
const df = `#!/bin/sh
echo 'Filesystem 1024-blocks Used Available Capacity Mounted on'
echo '/dev/vda1 2147483648 1073741824 1073741824 50% /'
`;

// value: the PATH of a guest's shell whose working folder is given, its own `df` before the system's programs.
export function programsBeside(working: string): string {
    const bin = join(working, '..', 'guest-bin');
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, 'df'), df, { mode: 0o755 });
    return `${bin}:/usr/bin:/bin`;
}

// value: a guest's shell as the system's own `sh` answers it, a folder its user's home and another its working folder,
// so the scripts a copy sends run as they are written, each path a parameter; every command it was handed is kept.
export function sh(
    home: string,
    working: string,
): Shell & { readonly asked: (readonly string[])[] } {
    const asked: (readonly string[])[] = [];
    const scratch = join(working, '..', 'guest-scratch');
    mkdirSync(scratch, { recursive: true });
    const path = programsBeside(working);
    return {
        asked,
        close: async () => {
            await Promise.resolve();
        },
        run: async (_context: Context, words: readonly string[], input?: Input) => {
            asked.push([...words]);
            const ran = Bun.spawn([...words], {
                cwd: working,
                env: { HOME: home, PATH: path, TMPDIR: scratch },
                stderr: 'pipe',
                stdin: await gathered(input),
                stdout: 'pipe',
            });
            const [output, errors, exit] = await Promise.all([
                new Response(ran.stdout).bytes(),
                new Response(ran.stderr).text(),
                ran.exited,
            ]);
            return { errors, exit, output };
        },
    };
}
