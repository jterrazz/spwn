import { isAbsolute, join, relative } from 'node:path';

import { clean, state as stateOf } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { from as failureOf } from '../../../../../kernel/failure/mode.ts';
import { noFile, noFolder } from '../../../../system/contract/errors.ts';
import type { Files, Read } from '../../../../system/contract/files.ts';
import { renames, useFolder } from '../../../contract/use.ts';

// value: the home of an account: its path, and the door of its files.
type Account = { readonly files: () => Promise<Files>; readonly path: string };

// value: the most bytes one choice, or the file of renames, is read at, as the command line reads them.
const most = 65_536;

// value: the home as the engine opened it: its whole path, and the door of its files, which follows no link.
export type Homed = () => Promise<readonly [path: string, files: Files]>;

function absent(error: unknown): boolean {
    const { code } = failureOf(error).mode;
    return code === noFile.code || code === noFolder.code;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: a document read as JSON, or nothing when it is none.
function parsed(bytes: Uint8Array): unknown {
    try {
        return JSON.parse(decoder.decode(bytes)) as unknown;
    } catch {
        return undefined;
    }
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function texted(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

// value: one choice written as the command line writes it: the machine, the one before, then since when, each left
// out when empty.
function choiceLine(machine: string, before: string, since: string): Uint8Array {
    const fields = [
        ...(machine === '' ? [] : [`"machine":${JSON.stringify(machine)}`]),
        ...(before === '' ? [] : [`"before":${JSON.stringify(before)}`]),
        ...(since === '' ? [] : [`"since":${JSON.stringify(since)}`]),
    ];
    return encoder.encode(`{${fields.join(',')}}\n`);
}

async function readOrAbsent(
    context: Context,
    files: Files,
    name: string,
): Promise<Read | undefined> {
    try {
        return await files.read(context, name, most);
    } catch (error) {
        if (absent(error)) {
            return undefined;
        }
        throw error;
    }
}

async function rewritten(
    context: Context,
    files: Files,
    name: string,
    names: { readonly from: string; readonly to: string },
): Promise<void> {
    const read = await readOrAbsent(context, files, name);
    const choice = read === undefined ? undefined : parsed(read.bytes);
    if (read === undefined || !isRecord(choice)) {
        return;
    }
    const [machine, before] = [texted(choice.machine), texted(choice.before)];
    if (machine !== names.from && before !== names.from) {
        return;
    }
    const data = choiceLine(
        machine === names.from ? names.to : machine,
        before === names.from ? names.to : before,
        texted(choice.since),
    );
    await files.write(context, name, { data, mode: 0o600, seen: read.seen });
}

// value: the renames a file keeps, each old name with its newest, none when it is not one map of names.
function renamesOf(read: Read | undefined): Map<string, string> {
    const held = read === undefined ? undefined : parsed(read.bytes);
    return new Map(
        isRecord(held)
            ? Object.entries(held).flatMap(([old, now]) =>
                  typeof now === 'string' ? [[old, now] as const] : [],
              )
            : [],
    );
}

// value: whether two names are one to the engine, which finds a machine by its name in any case.
function same(one: string, other: string): boolean {
    return one.toLowerCase() === other.toLowerCase();
}

async function trailed(
    context: Context,
    files: Files,
    name: string,
    followed: { readonly from: string; readonly missed: boolean; readonly to: string },
): Promise<void> {
    const read = await readOrAbsent(context, files, name);
    if (read === undefined && !followed.missed) {
        return;
    }
    const kept = renamesOf(read);
    for (const [old, now] of kept) {
        if (now === followed.from) {
            kept.set(old, followed.to);
        }
    }
    if (followed.missed) {
        kept.set(followed.from, followed.to);
    }
    for (const old of kept.keys()) {
        if (same(old, followed.to)) {
            kept.delete(old);
        }
    }
    const sorted = Object.fromEntries([...kept].toSorted(([a], [b]) => (a < b ? -1 : 1)));
    const data = encoder.encode(`${JSON.stringify(sorted)}\n`);
    await files.write(context, name, {
        data,
        mode: 0o600,
        seen: read?.seen ?? { sum: '', there: false },
    });
}

// value: what refused each choice that names a machine and could not be rewritten to its new name.
async function everyRewritten(
    context: Context,
    files: Files,
    choices: readonly string[],
    names: { readonly from: string; readonly to: string },
): Promise<readonly unknown[]> {
    const missed: unknown[] = [];
    for (const name of choices) {
        try {
            await rewritten(context, files, name, names);
        } catch (error) {
            missed.push(error);
        }
    }
    return missed;
}

// value: the choices every terminal keeps with `use`, below the home in the folder of Spwn's state, reached through
// the door of the home, which follows no link.
export class Folder {
    readonly #home: Homed;
    readonly #state: string;

    constructor(given: { readonly home: Homed; readonly state: string }) {
        this.#home = given.home;
        this.#state = given.state;
    }

    // invariant: a rename rewrites every choice that names the machine, as the one a terminal uses or the one it used
    // before, to the new name, each file as it was seen, so a choice the command line writes meanwhile is never lost.
    // A choice that cannot be rewritten leaves the rename in the file of renames, beside the choices, so the next
    // command of that terminal follows it and says so. Every rename carries the file on, missed or not: a name it keeps
    // as new is carried to the newest, and a name renamed to is taken out of it as old, since a machine holds it now. A
    // folder with no choice in it is left as it is. A machine made is told as renamed from no name: its name is taken out
    // of the file alike, and a choice that still named the machine that had it before follows that one first.
    async follow(context: Context, from: string, to: string): Promise<void> {
        const [home, files] = await this.#home();
        const below = relative(home, this.#state);
        if (below === '' || below === '..' || below.startsWith('../') || isAbsolute(below)) {
            throw new Error('the folder of the state is not below the home');
        }
        const kept = join(below, useFolder);
        let names: readonly string[] = [];
        try {
            names = await files.list(context, kept);
        } catch (error) {
            if (absent(error)) {
                return;
            }
            throw error;
        }
        const choices = names.filter((one) => one !== renames).map((one) => join(kept, one));
        const read = await readOrAbsent(context, files, join(kept, renames)).catch(() => undefined);
        const had = [...renamesOf(read)].filter(([old]) => same(old, to));
        for (const [old, now] of had) {
            await everyRewritten(context, files, choices, { from: old, to: now });
        }
        if (from === '' && had.length === 0) {
            return;
        }
        const missed =
            from === '' ? [] : await everyRewritten(context, files, choices, { from, to });
        await trailed(context, files, join(kept, renames), {
            from,
            missed: missed.length > 0,
            to,
        });
        if (missed.length > 0) {
            throw new AggregateError(missed, 'a choice was not rewritten');
        }
    }
}

// invariant: the choices that follow a renamed machine are the ones of the home the engine was handed; an engine with
// no home, or one that is no whole path, follows none.
export function following(
    home: Account | undefined,
): (context: Context, from: string, to: string) => Promise<void> {
    return async (context, from, to) => {
        if (home === undefined || !clean(home.path)) {
            return;
        }
        const opened: Homed = async () => [home.path, await home.files()];
        const uses = new Folder({ home: opened, state: stateOf(() => home.path) });
        await uses.follow(context, from, to);
    };
}
