import type { Notice } from '../../contract/documents.ts';
import type { Files } from './gateway/files.ts';

type Real = NonNullable<Files['real']>;

function folderOf(path: string): string {
    return path.slice(0, path.lastIndexOf('/')) || '/';
}

// value: a path whose first folder alone is followed: `/tmp` and `/var` are links on every Mac, and say nothing of a
// project.
async function rooted(real: Real, path: string): Promise<string> {
    const [, first = '', ...rest] = path.split('/');
    const root = rest.length === 0 ? `/${first}` : await real(`/${first}`);
    return [root, ...rest].join('/');
}

// invariant: a person names a file wherever it is, and its parents are read from beside it, so nothing is refused: the
// plan says each file that is not where its name puts it. The file itself, when a link leads to another place, and each
// file it extends that is outside the folder the file is really in. A file named by a relative path is one of the
// project, whose door refuses a link and a path that leaves it, so a parent named from the root alone can be outside.
export async function outsideOf(
    real: Files['real'],
    file: string,
    names: Iterable<string>,
): Promise<readonly Notice[]> {
    if (real === undefined) {
        return [];
    }
    const typed = file.startsWith('/');
    const at = await real(file);
    const folder = typed ? folderOf(at) : await real('.');
    const linked =
        !typed || at === (await rooted(real, file))
            ? []
            : [{ key: '', says: `a link leads out of ${folderOf(file)}: the file read is ${at}` }];
    const others: Notice[] = [];
    for (const name of new Set(names)) {
        const found = name === file || !name.startsWith('/') ? at : await real(name);
        if (found !== at && !found.startsWith(folder === '/' ? '/' : `${folder}/`)) {
            others.push({
                key: 'extends',
                says: `the file read as its parent is ${found}, outside ${folder}`,
            });
        }
    }
    return [...linked, ...others];
}
