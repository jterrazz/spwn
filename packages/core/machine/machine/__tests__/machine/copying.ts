import {
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { realSystem } from '../../../../engine/system/__tests__/environment/installed.ts';
import type { Files } from '../../../../engine/system/contract/files.ts';
import type { Local } from '../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { Copier } from '../../internal/application/copy.ts';
import type { Home } from '../../internal/application/copy.ts';
import type { Copies } from '../../internal/application/gateway/copies.ts';
import type { Guests, Shell } from '../../internal/application/gateway/guest.ts';
import { Machines } from '../../internal/application/machines.ts';
import { unshared } from '../../internal/domain/machine.ts';
import { unkept } from '../../internal/infrastructure/memory/copies.ts';
import { Host } from './host.adapter.ts';
import { copyMarks } from './marking.ts';
import { sh, Sshd } from './shell.adapter.ts';

let scratch: string | undefined;
let opening: Promise<Local> | undefined;

// invariant: every folder of the proofs lies under one folder of the system's temporary files, made at its first use
// and taken away by `cleaned`, which each file of proofs that uses it runs after all its tests; never the owner's home.
function scratchFolder(): string {
    const temporary = realpathSync(tmpdir());
    scratch ??= mkdtempSync(join(temporary, 'machine-copy-'));
    return scratch;
}

// value: the folder of the proofs taken away whole, and the door opened in it forgotten, so the next proof makes both
// again.
export async function cleaned(): Promise<void> {
    await opening?.catch(() => undefined);
    if (scratch !== undefined) {
        rmSync(scratch, { force: true, recursive: true });
    }
    scratch = undefined;
    opening = undefined;
}

async function opened(): Promise<Local> {
    const told = await realSystem().opened(join(scratchFolder(), 'state'), scratchFolder());
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return told.local;
}

// value: a fresh folder of the proofs, its path and the engine's own door to its files.
export async function fresh(): Promise<readonly [Files, string]> {
    const at = mkdtempSync(join(scratchFolder(), 'home-'));
    opening ??= opened();
    const local = await opening;
    return [await local.files(at), at];
}

// value: bytes of every value, a zero and a line's end among them, that end on no line's end.
export function spread(size: number): Uint8Array {
    return Uint8Array.from({ length: size }, (_, at) => (at * 7) % 256);
}

function lay(root: string, name: string, data: string | Uint8Array): void {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), data, { mode: 0o600 });
}

// value: the files of the program's own tree and the owner's keys a home of the proofs holds beside his files: none
// may be read or written by a copy.
export const ownTree: Readonly<Record<string, string>> = {
    '.config/spwn-next/preferences.json': '{"theme":"dark"}\n',
    '.local/state/spwn-next/vault.json': '{"secrets":[]}\n',
    '.ssh/config': 'Host *\n',
    '.tart/vms/dev/config.json': '{"os":"linux"}\n',
    'Library/x': "the Mac's own\n",
};

// value: two running machines Spwn made and pinned, each with its own home, a stopped one, one never pinned, and one
// with no route to it; the home of this Mac holds the program's own tree beside the owner's files, a folder of a
// project among them, and a link to his keys.
export type Copying = {
    copier: Copier;
    readonly copies: Copies;
    readonly dialed: string[];
    readonly files: Files;
    readonly guests: Guests;
    readonly homes: ReadonlyMap<string, string>;
    readonly mac: string;
    readonly machines: Machines;
    readonly shells: (Shell & { readonly asked: (readonly string[])[] })[];
};

// value: the home of this Mac a copy of the proofs reaches: the program's own tree beside the owner's files, a folder
// of a project among them, and a link to his keys.
function laidHome(mac: string): void {
    for (const [name, content] of Object.entries(ownTree)) {
        lay(mac, name, content);
    }
    lay(mac, 'Documents/report.pdf', 'the report\n');
    lay(mac, 'Projects/site/index.html', '<p>site</p>\n');
    lay(mac, 'Projects/site/assets/logo.bin', spread(3000));
    mkdirSync(join(mac, 'Projects/site/empty'), { recursive: true });
    mkdirSync(join(mac, 'Downloads'), { recursive: true });
    symlinkSync('../.ssh', join(mac, 'Documents/keys'));
}

type Answered = 'real' | 'sshd' | ((home: string) => Copying['shells'][number]);

function answering(answered: Answered, root: string): (home: string) => Copying['shells'][number] {
    if (typeof answered === 'function') {
        return answered;
    }
    return (home) => (answered === 'real' ? sh(home, root) : new Sshd(home, scratchFolder()));
}

// value: the copy of the proofs, its machines answered by the proofs' sshd, or by the system's own `sh` running the
// scripts as they are written, or by the shell a proof reaches.
export async function copying(answered: Answered = 'sshd'): Promise<Copying> {
    const root = mkdtempSync(join(scratchFolder(), 'proof-'));
    const mac = join(root, 'someone');
    const homes = new Map<string, string>();
    for (const name of ['build', 'lab', 'raw']) {
        homes.set(name, join(root, name));
        mkdirSync(join(root, name), { recursive: true });
    }
    homes.set('far', join(root, 'lab'));
    laidHome(mac);
    opening ??= opened();
    const local = await opening;
    const files = await local.files(mac);
    const host = new Host(
        { name: 'build', state: 'running' },
        { name: 'lab', state: 'running' },
        { name: 'raw', state: 'running' },
        { name: 'far', state: 'running' },
        { name: 'off', state: 'stopped' },
        { name: 'half', state: 'not-made' },
    );
    const dialed: string[] = [];
    const shells: Copying['shells'] = [];
    const guests: Guests = {
        dial: async (_context: Context, name: string, fingerprint: string): Promise<Shell> => {
            if (fingerprint !== `SHA256:pinned-${name}`) {
                throw new Error('dialed under another print');
            }
            if (name === 'far') {
                throw new Error('no route to it');
            }
            dialed.push(name);
            const home = homes.get(name) ?? '';
            const shell = answering(answered, root)(home);
            shells.push(shell);
            return await Promise.resolve(shell);
        },
        pinned: async (_context: Context, name: string) =>
            await Promise.resolve(name === 'raw' ? '' : `SHA256:pinned-${name}`),
    };
    const machines = new Machines({ host, pages: [], unshared });
    const home = async (): Promise<Home> => await Promise.resolve({ files, path: mac });
    const copies = unkept();
    const marks = copyMarks(copies);
    return {
        copier: new Copier({ guests, home, machines, marks, project: `${mac}/Documents` }),
        copies,
        dialed,
        files,
        guests,
        homes,
        mac,
        machines,
        shells,
    };
}

// value: the names right under a folder, sorted; none when it is not there.
export function names(folder: string): readonly string[] {
    try {
        return readdirSync(folder).toSorted();
    } catch {
        return [];
    }
}

// value: the bytes a file holds; none when it is not there.
export function bytesOf(file: string): Uint8Array {
    try {
        return new Uint8Array(readFileSync(file));
    } catch {
        return new Uint8Array();
    }
}

export function text(file: string): string {
    return new TextDecoder().decode(bytesOf(file));
}
