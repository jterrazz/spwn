import {
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    readlinkSync,
    renameSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Said, Shell } from '../../../internal/application/gateway/guest.ts';
import { entered } from '../../../internal/domain/archive.ts';

// value: the bytes one read of a guest's file answers, as `dd bs=524288` reads them.
const part = 512 * 1024;

const encoder = new TextEncoder();

function said(exit: number, output = '', errors = ''): Said {
    return { errors, exit, output: encoder.encode(output) };
}

function octal(value: number, width: number): string {
    return `${value.toString(8).padStart(width - 1, '0')}\0`;
}

// value: one ustar header of the proofs, a link among the kinds it writes, as a guest's own tar writes one.
function header(name: string, flag: string, size: number, link = ''): Uint8Array {
    const block = new Uint8Array(512);
    const field = (at: number, width: number, value: string): void => {
        block.set(encoder.encode(value).subarray(0, width), at);
    };
    field(0, 100, name);
    field(100, 8, octal(flag === '5' ? 0o755 : 0o644, 8));
    field(108, 8, octal(0, 8));
    field(116, 8, octal(0, 8));
    field(124, 12, octal(size, 12));
    field(136, 12, octal(0, 12));
    field(148, 8, '        ');
    field(156, 1, flag);
    field(157, 100, link);
    field(257, 8, 'ustar\u000000');
    field(
        148,
        8,
        octal(
            block.reduce((sum, one) => sum + one, 0),
            7,
        ),
    );
    return block;
}

function joinedBytes(parts: readonly Uint8Array[]): Uint8Array {
    const whole = new Uint8Array(parts.reduce((sum, one) => sum + one.length, 0));
    let at = 0;
    for (const one of parts) {
        whole.set(one, at);
        at += one.length;
    }
    return whole;
}

// value: a folder archived as a guest's `tar -cf - .` archives it: `./` first, each folder by its name and a slash,
// each file with its bytes, a link as the link it is.
function tarred(root: string): Uint8Array {
    const parts: Uint8Array[] = [header('./', '5', 0)];
    const walk = (below: string): void => {
        for (const name of readdirSync(join(root, below)).toSorted()) {
            const inner = below === '' ? name : `${below}/${name}`;
            const at = join(root, inner);
            const held = lstatSync(at);
            if (held.isSymbolicLink()) {
                parts.push(header(`./${inner}`, '2', 0, readlinkSync(at)));
            } else if (held.isDirectory()) {
                parts.push(header(`./${inner}/`, '5', 0));
                walk(inner);
            } else {
                const data = readFileSync(at);
                parts.push(
                    header(`./${inner}`, '0', data.length),
                    data,
                    new Uint8Array((512 - (data.length % 512)) % 512),
                );
            }
        }
    };
    walk('');
    parts.push(new Uint8Array(1024));
    return joinedBytes(parts);
}

function unpacked(into: string, archive: Uint8Array): void {
    entered(archive, {
        file: (name, bytes) => {
            writeFileSync(join(into, name), bytes, { mode: 0o644 });
        },
        folder: (name) => {
            mkdirSync(join(into, name), { recursive: true });
        },
    });
}

function there(at: string): ReturnType<typeof lstatSync> | undefined {
    try {
        return lstatSync(at);
    } catch {
        return undefined;
    }
}

// value: one write a copy asks of a guest: where, under what name, keeping what is there or replacing it, a folder or
// a file, and its bytes.
type Write = {
    readonly at: string;
    readonly bytes: Uint8Array;
    readonly folder: boolean;
    readonly keep: boolean;
    readonly name: string;
};

function landedNew(at: string, write: Write): void {
    if (write.folder) {
        mkdirSync(at);
        unpacked(at, write.bytes);
        return;
    }
    writeFileSync(at, write.bytes, { flag: 'wx', mode: 0o644 });
}

// value: what came landed beside the name first, then put in its place, what was there moved aside and taken away.
function replaced(at: string, write: Write): void {
    const held = there(at);
    const aside = mkdtempSync(join(dirname(at), '.spwn-copy.'));
    try {
        const landing = join(aside, 'new');
        landedNew(landing, write);
        if (held !== undefined && (write.folder || !held.isFile())) {
            renameSync(at, join(aside, 'old'));
        }
        renameSync(landing, at);
    } finally {
        rmSync(aside, { force: true, recursive: true });
    }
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

    async run(_context: Context, words: readonly string[], input?: Uint8Array): Promise<Said> {
        this.asked.push([...words]);
        if (words.length > 2 && words[0] === 'rm') {
            for (const name of words.slice(2).filter((one) => one !== '--')) {
                rmSync(name, { force: true, recursive: true });
            }
            return await Promise.resolve(said(0));
        }
        if (words.length < 5 || words[0] !== 'sh' || words[1] !== '-c' || words[3] !== 'sh') {
            throw new Error('this guest answers the scripts of a copy alone');
        }
        return await Promise.resolve(this.#script(words.slice(4), input ?? new Uint8Array()));
    }

    #script(parameters: readonly string[], bytes: Uint8Array): Said {
        const [path = '', name = '', keep = '', kind = ''] = parameters;
        const at = this.#placed(path);
        if (parameters.length === 1) {
            return this.#packed(at);
        }
        if (parameters.length === 2) {
            return this.#read(at, Number(name));
        }
        if (parameters.length === 4) {
            return this.#written({
                at,
                bytes,
                folder: kind === 'folder',
                keep: keep === 'keep',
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
            return said(23);
        }
        if (held?.isDirectory() !== true) {
            return said(20);
        }
        const file = join(mkdtempSync(join(this.#scratch, 'guest-archive-')), 'archive.tar');
        writeFileSync(file, tarred(at));
        return said(0, file);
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

// value: a guest's shell as the system's own `sh` answers it, a folder its user's home and another its working folder,
// so the scripts a copy sends run as they are written, each path a parameter; every command it was handed is kept.
export function sh(
    home: string,
    working: string,
): Shell & { readonly asked: (readonly string[])[] } {
    const asked: (readonly string[])[] = [];
    return {
        asked,
        close: async () => {
            await Promise.resolve();
        },
        run: async (_context: Context, words: readonly string[], input?: Uint8Array) => {
            asked.push([...words]);
            const ran = Bun.spawn([...words], {
                cwd: working,
                env: { HOME: home, PATH: '/usr/bin:/bin' },
                stderr: 'pipe',
                stdin: input ?? new Uint8Array(),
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
