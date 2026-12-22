import { Program } from '@spwn/core/kernel/command/command';
import { background } from '@spwn/core/kernel/confirmation/context';
import { compose, errNoFile, errNoFolder } from '@spwn/primitives/library';
import type { Folder } from '@spwn/primitives/library';
import { lstat, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

// value: a program of someone else's that holds the Library alone: it names a folder, reads it, prints what the Library
// says of it and ends. It follows no source and writes nothing.
const [root = ''] = process.argv.slice(2);

const refused = async (): Promise<never> =>
    await Promise.reject(new Error('this program only reads'));

const folder: Folder = {
    create: refused,
    createEntry: refused,
    list: async (_context, name) => {
        const names = await readdir(join(root, name)).catch(() => undefined);
        if (names === undefined) {
            throw errNoFolder;
        }
        return names.toSorted();
    },
    read: async (_context, name) => {
        const held = await lstat(join(root, name)).catch(() => undefined);
        if (held?.isFile() !== true) {
            throw errNoFile;
        }
        return new Uint8Array(await readFile(join(root, name)));
    },
};

const { calls } = compose({
    clone: { blob: refused, entries: refused, head: refused, origin: refused },
    copies: { at: join(root, '.copies'), open: refused },
    git: {
        changed: refused,
        checkout: refused,
        clone: refused,
        fetch: refused,
        head: refused,
        status: refused,
    },
    open: refused,
    project: folder,
    root,
    shipped: { list: async () => await Promise.resolve([]), read: refused, stat: refused },
    sources: {
        follow: refused,
        forget: refused,
        get: async () =>
            await Promise.resolve([{ address: '', commit: '', folder: '', name: '' }, false]),
        list: async () => await Promise.resolve([]),
    },
});

const [exit, said, wrong] = await new Program({ calls, name: 'shelf' }).told(background(), [
    'library',
    'list',
    '--source',
    'yours',
]);
process.stdout.write(said);
process.stderr.write(wrong);
process.exitCode = exit;
