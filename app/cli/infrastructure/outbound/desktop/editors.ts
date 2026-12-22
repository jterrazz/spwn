import { editorKey } from '@spwn/core/engine/engine/contract/preferences';
import { preferences } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { isAbsolute, join, relative } from 'node:path';

import type { Opening } from '../../../application/gateway/terminal.ts';
import type { Files } from '../uses/uses.ts';
import { preferred } from './preferred.ts';
import type { Own } from './preferred.ts';

// value: where the editor of `preferences edit` is named and looked for: the owner's preferences; the folders this
// terminal searches for a program; and the folder of the state, with the door on the home, where the path found for a
// name is kept.
type Given = Own & {
    readonly files: () => Promise<Files>;
    readonly path: string;
    readonly state: string;
};

// value: the editor that opens when the preferences name none, or one that is no longer there.
const standing = '/usr/bin/nano';

// value: the path found for a name the preferences hold.
type Found = { readonly name: string; readonly path: string };

// value: the most bytes the path kept for a name is read at.
const most = 65_536;

// value: the bits of a mode that let someone run a file.
const runs = [0o100, 0o010, 0o001];

// value: whether a file that someone may run is at a path.
async function runnable({ kernel }: Given, path: string): Promise<boolean> {
    const told = await kernel.boot.stat(path);
    return (
        'value' in told &&
        told.value.kind === 'file' &&
        runs.some((bit) => Math.floor(told.value.mode / bit) % 2 === 1)
    );
}

// value: the first program of a name in the folders this terminal searches, those named from the root alone.
async function lookedFor(given: Given, name: string): Promise<string | undefined> {
    for (const folder of given.path.split(':').filter((one) => isAbsolute(one))) {
        const path = join(folder, name);
        if (await runnable(given, path)) {
            return path;
        }
    }
    return undefined;
}

// invariant: the path found for a name is kept in the state, beside the choices of the terminals, never in the file of
// the owner. A file that is not one path found keeps none, so the name is looked for again, and said again.
async function kept(given: Given, context: Context): Promise<Found | undefined> {
    try {
        const files = await given.files();
        const { bytes } = await files.read(context, keptIn(given), most);
        const held: unknown = JSON.parse(new TextDecoder().decode(bytes));
        const [name, path] =
            typeof held === 'object' && held !== null
                ? [Reflect.get(held, 'name'), Reflect.get(held, 'path')]
                : [];
        return typeof name === 'string' && typeof path === 'string' && isAbsolute(path)
            ? { name, path }
            : undefined;
    } catch {
        return undefined;
    }
}

const keptIn = ({ home, state }: Given): string => join(relative(home, state), 'editor');

// invariant: the path found is kept, or none once it is gone. A path that cannot be kept opens all the same: it is
// looked for, and said, the next time too.
async function keep(given: Given, context: Context, found?: Found): Promise<void> {
    try {
        const files = await given.files();
        const name = keptIn(given);
        const seen = await files.read(context, name, most).then(
            (read) => read.seen,
            () => ({ sum: '', there: false }),
        );
        if (found === undefined) {
            await files.remove(context, name, seen);
            return;
        }
        await files.private(context, relative(given.home, given.state));
        const data = new TextEncoder().encode(`${JSON.stringify(found)}\n`);
        await files.write(context, name, { data, mode: 0o600, seen });
    } catch {
        // invariant: the program found opens, kept or not.
    }
}

// invariant: a plain name is looked for once: the path found is said, kept, and run from then on, whatever comes before
// it in the folders searched later. Once that path is gone it is kept no more, so the next command looks for the name
// again and says what it finds. A name found nowhere is refused, with the file that holds it.
async function program(given: Given, context: Context, name: string): Promise<Partial<Opening>> {
    const held = await kept(given, context);
    if (held?.name === name) {
        if (await runnable(given, held.path)) {
            return { editor: [held.path] };
        }
        await keep(given, context);
        return { gone: held.path };
    }
    const path = await lookedFor(given, name);
    if (path === undefined) {
        throw new Error(
            `no editor \`${name}\` is in the folders this terminal searches: correct \`editor\` in ${join(given.home, preferences())}`,
        );
    }
    await keep(given, context, { name, path });
    return { editor: [path], found: path };
}

// invariant: the editor is the one the owner's preferences name, by its path or its name, with the words after it, else
// the default: never one the environment or the folder it is typed in names. One that is no longer there is said, and
// the default opens in its place. `unset` is the preferences file while it names none.
export function editorsOf(given: Given): (context: Context) => Promise<Opening> {
    const { home } = given;
    return async (context) => {
        const own = await preferred(given, editorKey);
        const [name = '', ...words] = own.split(/[ \t]+/u);
        if (name === '') {
            return { editor: standing, unset: join(home, preferences()) };
        }
        if (name.includes('/')) {
            return isAbsolute(name) && !(await runnable(given, name))
                ? { editor: standing, gone: name }
                : { editor: own };
        }
        const { editor, found, gone } = await program(given, context, name);
        if (gone !== undefined || editor === undefined) {
            return { editor: standing, gone: gone ?? name };
        }
        return { editor: [editor, ...words].flat(), ...(found === undefined ? {} : { found }) };
    };
}
