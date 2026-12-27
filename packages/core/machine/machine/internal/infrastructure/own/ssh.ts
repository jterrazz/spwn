import { noFile, noFolder } from '../../../../../engine/system/contract/errors.ts';
import type { Files, Seen } from '../../../../../engine/system/contract/files.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { Ordered } from '../../application/ordered.ts';
import { configFile, deviceFile, includedFile, knownFile, spell } from '../../application/ssh.ts';
import { include } from '../../domain/ssh.ts';
import type { Places } from '../../domain/ssh.ts';
import type { Record } from './record.ts';

// value: the files Spwn keeps for the owner's own ssh, in the folder of the program's state: the door of that folder
// and its whole path, the program that carries a session, this Mac's device key's public line, what the names of its
// machines end with in the owner's ssh, its channel's hosts, and the marked block led first in the owner's
// `~/.ssh/config`, put and taken back as `packages/core/machine/setting` writes a block.
export type SSH = {
    readonly hosts: string;
    readonly lead: (text: string, body: string) => string;
    readonly own?: (context: Context) => Promise<string>;
    readonly path: string;
    readonly program: string;
    readonly state: () => Promise<Files>;
    readonly unlead: (text: string, body: string) => string;
};

// value: the owner's home as a share is read through: where it is, the door of its files, and the home the system's
// list of users gives the owner's account, which HOME may name apart; empty when it names none; and the bytes free on the
// disk of a folder.
export type Home = {
    readonly account: string;
    readonly files: Files;
    readonly path: string;
    readonly room?: (context: Context, folder: string) => Promise<number | undefined>;
};

// value: the agent's socket, beside the engine's in the folder of the program's state, and the owner's own
// configuration, by its name in his home.
export const agentFile = 'agent.sock';
const hisFile = '.ssh/config';
const hisFolder = '.ssh';
const most = 1024 * 1024;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: a path below a folder, by its whole path.
function below(folder: string, name: string): string {
    return `${folder.replace(/\/+$/u, '')}/${name}`;
}

// value: the whole path of Spwn's own ssh configuration, the one `machines ssh` and `machines exec` run ssh on.
export function config(s: SSH): string {
    return below(s.path, configFile);
}

// value: the whole path of the configuration the owner's `Include` reads.
function included(s: SSH): string {
    return below(s.path, includedFile);
}

function places(s: SSH): Places {
    return {
        agent: below(s.path, agentFile),
        device: below(s.path, deviceFile),
        hosts: s.hosts,
        known: below(s.path, knownFile),
        program: s.program,
    };
}

// value: whether the door said the name is not there, the file or a folder on its way.
export function absent(error: unknown): boolean {
    const code = held(error)?.mode.code;
    return code === noFile.code || code === noFolder.code;
}

// value: bytes as letters one for one, whatever their encoding, so a text edited around them keeps every one of his.
const lettered = (bytes: Uint8Array): string => Buffer.from(bytes).toString('latin1');

// value: the owner's own ssh configuration as his home's door reads it, how it was seen, and the home; empty, and
// seen not there, when he has none or no home is handed.
export async function his(
    context: Context,
    home: ((context: Context) => Promise<Home>) | undefined,
): Promise<readonly [bytes: Uint8Array, seen: Seen, home: Home | undefined]> {
    const nothing: Seen = { sum: '', there: false };
    if (home === undefined) {
        return [new Uint8Array(), nothing, undefined];
    }
    const opened = await home(context);
    try {
        const got = await opened.files.read(context, hisFile, most);
        return [got.bytes, got.seen, opened];
    } catch (error) {
        if (absent(error)) {
            return [new Uint8Array(), nothing, opened];
        }
        throw error;
    }
}

// invariant: Spwn's own configuration, the one its owner's `Include` reads, known hosts and device key's public file
// are written from the records alone, each machine by its id, the record's key, and the host key its record pins, by
// the ssh files' one writer: a machine's name is written to no file ssh reads.
// Spwn's own configuration holds a block for every machine pinned, so `machines ssh` and `machines exec` always dial
// under the pin; the one his `Include` reads holds none for a name his own file declares. With no state folder,
// nothing is written.
async function spelled(
    context: Context,
    s: SSH | undefined,
    book: Book<Record>,
    home: ((context: Context) => Promise<Home>) | undefined,
): Promise<void> {
    if (s === undefined) {
        return;
    }
    const [entries] = await book.list(context);
    const machines = entries.map((entry) => ({
        hostKey: entry.document.host_key ?? '',
        name: entry.key,
    }));
    const [bytes] = await his(context, home);
    const device = s.own === undefined ? '' : await s.own(context).catch(() => '');
    const state = await s.state();
    await spell(context, state, {
        device,
        his: decoder.decode(bytes),
        machines,
        places: places(s),
    });
}

// invariant: the block is led first, or taken back, in the owner's file, a file made when he has none, in a folder
// closed to others; every byte of his stays, and a file the edit leaves as it is is never written.
async function edited(
    context: Context,
    s: SSH | undefined,
    home: ((context: Context) => Promise<Home>) | undefined,
    lead: boolean,
): Promise<void> {
    if (s === undefined || home === undefined) {
        return;
    }
    const [bytes, seen, opened] = await his(context, home);
    const text = lettered(bytes);
    const line = include(included(s));
    const body = lettered(encoder.encode(line));
    const changed = lead ? s.lead(text, body) : s.unlead(text, body);
    if (changed === text || opened === undefined) {
        return;
    }
    if (!seen.there) {
        await opened.files.private(context, hisFolder);
    }
    await opened.files.write(context, hisFile, {
        data: new Uint8Array(Buffer.from(changed, 'latin1')),
        mode: 0o600,
        seen,
    });
}

// invariant: two starts write the ssh files one after the other, so none writes over what the other did.
export class SSHFiles {
    readonly #ordered = new Ordered();

    async spelled(...given: Parameters<typeof spelled>): Promise<void> {
        await this.#ordered.one(async () => {
            await spelled(...given);
        });
    }

    async edited(...given: Parameters<typeof edited>): Promise<void> {
        await this.#ordered.one(async () => {
            await edited(...given);
        });
    }
}
