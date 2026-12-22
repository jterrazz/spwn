import { renames, unkept, useFolder } from '@spwn/core/engine/engine/contract/use';
import type { Choice } from '@spwn/core/engine/engine/contract/use';
import { noFile, noFolder } from '@spwn/core/engine/system';
import type { Local } from '@spwn/core/engine/system/contract';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';

import { BrokenError, terminalName } from '../../../application/gateway/uses.ts';
import type { Uses } from '../../../application/gateway/uses.ts';

// value: the files below one folder, through the door.
export type Files = Awaited<ReturnType<Local['files']>>;

// value: the most bytes the choice of one terminal, or the file of renames beside them, is read at.
const most = 65_536;

// value: the codes of a name with nothing at it, which reads as nothing kept.
const absentCodes: ReadonlySet<string> = new Set([noFile.code, noFolder.code]);

function absent(error: unknown): boolean {
    return absentCodes.has(from(error).mode.code);
}

// value: what the bytes of a file hold as JSON, none when they are not JSON.
function parsed(bytes: Uint8Array): unknown {
    try {
        return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
    } catch {
        return undefined;
    }
}

// invariant: a choice as a file keeps it: bytes that are not one whole object, its machine, the one before and its time
// each a text when it is there, are no choice and are refused, so a file cut short never reads as This Mac.
function choiceOf(name: string, bytes: Uint8Array): Choice {
    const held = parsed(bytes);
    if (typeof held !== 'object' || held === null || Array.isArray(held)) {
        throw unkept.because(name, new BrokenError('the file holds no whole choice'));
    }
    const choice: Record<string, string> = {};
    for (const key of ['machine', 'before', 'since']) {
        const value: unknown = Reflect.get(held, key) ?? (Object.hasOwn(held, key) ? null : '');
        if (typeof value !== 'string') {
            throw unkept.because(
                name,
                new BrokenError(`the file holds a \`${key}\` that is no text`),
            );
        }
        if (value !== '') {
            choice[key] = value;
        }
    }
    return choice;
}

// value: the choice of each terminal, kept below the home in the folder `use` of the program's state, as the released
// program kept it, through the door opened on the home at each read and write; whether any terminal ever chose; and
// whether the terminal a name was kept for is gone, so its choice goes with it; and whether a file of the folder may be
// written by another account.
export class Folder implements Uses {
    readonly chosen: () => Promise<boolean>;
    readonly exposed: (file: string) => Promise<boolean>;
    readonly gone: ((terminal: string) => Promise<boolean>) | undefined;
    readonly home: string;
    readonly open: (root: string) => Promise<Files>;
    readonly state: string;

    constructor(folder: {
        readonly chosen?: () => Promise<boolean>;
        readonly exposed?: (file: string) => Promise<boolean>;
        readonly gone?: (terminal: string) => Promise<boolean>;
        readonly home: string;
        readonly open: (root: string) => Promise<Files>;
        readonly state: string;
    }) {
        this.chosen = folder.chosen ?? (async () => await Promise.resolve(true));
        this.exposed = folder.exposed ?? (async () => await Promise.resolve(false));
        this.gone = folder.gone;
        this.home = folder.home;
        this.open = folder.open;
        this.state = folder.state;
    }

    // invariant: a terminal that chose nothing reads as no choice, and one whose file is there and is not one choice is
    // refused, as is one another account can write, there or taken away; a file of the folder is reached by the name of
    // its terminal alone, never outside the folder.
    async read(context: Context, terminal: string): Promise<Choice | undefined> {
        if (!(await this.chosen())) {
            return undefined;
        }
        const [files, name] = await this.opened(terminal);
        const bytes = await this.bytes(context, files, name);
        if (await this.exposed(terminal)) {
            throw unkept.because(name, new BrokenError('another account can write it'));
        }
        return bytes === undefined ? undefined : choiceOf(name, bytes);
    }

    // invariant: a machine is renamed when the file of renames, which the engine writes beside the choices, keeps a new
    // name for it. A file absent, that another account can write, or that is not one map of names keeps none: the choice is then followed by the name it
    // holds, which is said first and refused when no machine has it.
    async renamed(context: Context, machine: string): Promise<string | undefined> {
        const [files, name] = await this.placed(renames);
        const bytes = await this.bytes(context, files, name);
        const trusted = bytes !== undefined && !(await this.exposed(renames));
        const held = trusted ? parsed(bytes) : undefined;
        const now: unknown =
            typeof held === 'object' &&
            held !== null &&
            !Array.isArray(held) &&
            Object.hasOwn(held, machine)
                ? Reflect.get(held, machine)
                : undefined;
        return typeof now === 'string' && now !== '' ? now : undefined;
    }

    // invariant: the folders of the state and of the choices are made as the engine makes them, closed to others, before
    // anything is kept there, and one found open is closed first; the file is replaced whole at 0600, or taken away when the choice is none, This Mac with
    // nothing before. The file of every other terminal whose session is gone is taken away after.
    async write(context: Context, terminal: string, choice: Choice): Promise<void> {
        const [files, name] = await this.opened(terminal);
        const kept = join(relative(this.home, this.state), useFolder);
        await this.closed(context, files, kept);
        const seen = await this.seen(context, files, name);
        if (seen.there) {
            await this.closed(context, files, name);
        }
        await this.kept(name, async () => {
            if ((choice.machine ?? '') === '' && (choice.before ?? '') === '') {
                if (seen.there) {
                    await files.remove(context, name, seen);
                }
                return;
            }
            await files.private(context, kept);
            const data = new TextEncoder().encode(`${JSON.stringify(choice)}\n`);
            await files.write(context, name, { data, mode: 0o600, seen });
        });
        await this.pruned(context, files, kept, terminal);
    }

    // invariant: the names answered are those of the folder alone, none when no terminal ever chose.
    async among(context: Context, mine: (name: string) => boolean): Promise<readonly string[]> {
        if (!(await this.chosen())) {
            return [];
        }
        const [files, name] = await this.placed(renames);
        const kept = dirname(name);
        const names = await this.names(context, files, kept);
        return names.filter(mine).map((one) => join(kept, one));
    }

    async forget(context: Context, file: string): Promise<void> {
        const [files, name] = await this.opened(basename(file));
        await this.closed(context, files, dirname(name));
        await this.taken(context, files, name);
    }

    // value: the names of the folder of choices, none when it is not there.
    private async names(
        context: Context,
        files: Files,
        kept: string,
    ): Promise<readonly string[]> {
        let names: readonly string[] = [];
        await this.there(kept, async () => {
            names = await files.list(context, kept);
        });
        return names;
    }

    // invariant: a file or a folder there is left to its owner alone; one not there is left as it is.
    private async closed(context: Context, files: Files, name: string): Promise<void> {
        await this.there(name, async () => {
            await files.tighten(context, name);
        });
    }

    // invariant: a file is taken away as it was seen; one taken away meanwhile is no failure.
    private async taken(context: Context, files: Files, name: string): Promise<void> {
        const seen = await this.seen(context, files, name);
        await this.there(name, async () => {
            await files.remove(context, name, seen);
        });
    }

    // invariant: the file of a terminal whose session is gone is taken away, and the terminal that writes is never
    // judged gone.
    private async pruned(
        context: Context,
        files: Files,
        kept: string,
        terminal: string,
    ): Promise<void> {
        const { gone } = this;
        if (gone === undefined) {
            return;
        }
        for (const other of await this.names(context, files, kept)) {
            if (other !== terminal && (await gone(other))) {
                await this.taken(context, files, join(kept, other));
            }
        }
    }

    // value: what was seen of a file, not there when nothing is at its name.
    private async seen(
        context: Context,
        files: Files,
        name: string,
    ): Promise<Awaited<ReturnType<Files['read']>>['seen']> {
        let seen = { sum: '', there: false };
        await this.there(name, async () => {
            ({ seen } = await files.read(context, name, most));
        });
        return seen;
    }

    // value: the bytes of a file, none when nothing is at its name; any other refusal is the choice unkept.
    private async bytes(
        context: Context,
        files: Files,
        name: string,
    ): Promise<Uint8Array | undefined> {
        try {
            const read = await files.read(context, name, most);
            return read.bytes;
        } catch (error) {
            if (absent(error)) {
                return undefined;
            }
            throw unkept.because(name, error);
        }
    }

    // value: a step on the folder of choices, any refusal of it the choice unkept.
    private async kept(name: string, step: () => Promise<void>): Promise<void> {
        try {
            await step();
        } catch (error) {
            throw unkept.because(name, error);
        }
    }

    // value: a step on what may not be there, which is then no step.
    private async there(name: string, step: () => Promise<void>): Promise<void> {
        await this.kept(name, async () => {
            try {
                await step();
            } catch (error) {
                if (!absent(error)) {
                    throw error;
                }
            }
        });
    }

    // value: the door on the home and the name of the terminal's file below it; a folder of state that is not below a
    // home written clean has nowhere to keep a choice, and a terminal named outside the names the command line keeps
    // has no file there, whoever asks.
    private async opened(terminal: string): Promise<readonly [files: Files, name: string]> {
        if (!terminalName.test(terminal)) {
            throw unkept.of(terminal);
        }
        return await this.placed(terminal);
    }

    // value: the door on the home and the name of a file of the folder of choices below it.
    private async placed(file: string): Promise<readonly [files: Files, name: string]> {
        const below = relative(this.home, this.state);
        if (
            this.home === '' ||
            !isAbsolute(this.home) ||
            below === '' ||
            below === '..' ||
            below.startsWith('../') ||
            isAbsolute(below)
        ) {
            throw unkept.of(this.state);
        }
        let files: Files;
        try {
            files = await this.open(this.home);
        } catch (error) {
            throw unkept.because(this.home, error);
        }
        return [files, join(below, useFolder, file)];
    }
}
