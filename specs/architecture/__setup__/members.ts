import type { Files } from '../../__setup__/files.ts';
import { fieldOf, keysOf, listOf, manifestOf, parsed } from './fields.ts';

// value: one member of the workspace: its folder, the name a package import says, what it exports, and the libraries
// it depends on to run.
export type Member = {
    readonly dependencies: readonly string[];
    readonly exports: unknown;
    readonly folder: string;
    readonly name: string;
};

function expanded(files: Files, pattern: string): readonly string[] {
    let folders = [''];
    for (const part of pattern.split('/')) {
        folders = folders.flatMap((folder) => {
            const joined = (name: string): string => (folder === '' ? name : `${folder}/${name}`);
            if (part !== '*') {
                return [joined(part)];
            }
            return files
                .list(folder)
                .filter((entry) => entry.folder && !entry.name.startsWith('.'))
                .map((entry) => joined(entry.name));
        });
    }
    return folders;
}

// value: the members the workspace lists, each a folder that holds a `package.json` with a name.
export function membersOf(files: Files): readonly Member[] {
    const workspace = parsed(files.read('pnpm-workspace.yaml')) ?? {};
    const members: Member[] = [];
    for (const pattern of listOf(workspace.packages).filter((glob) => !glob.startsWith('!'))) {
        for (const folder of expanded(files, pattern)) {
            const manifest = manifestOf(files.read(`${folder}/package.json`));
            if (manifest !== undefined && typeof manifest.name === 'string') {
                members.push({
                    dependencies: keysOf(manifest.dependencies),
                    exports: manifest.exports,
                    folder,
                    name: manifest.name,
                });
            }
        }
    }
    return members;
}

// invariant: a member's files end where a nested member begins: a file belongs to the deepest member holding it.
export function memberOf(
    held: { readonly members: readonly Member[] },
    path: string,
): Member | undefined {
    return held.members
        .filter((member) => path.startsWith(`${member.folder}/`))
        .toSorted((left, right) => right.folder.length - left.folder.length)[0];
}

const conditions = ['bun', 'import', 'default', 'types'];

function targetOf(value: unknown): string | undefined {
    if (typeof value === 'string') {
        return value;
    }
    if (Array.isArray(value)) {
        return targetOf(value[0]);
    }
    if (typeof value !== 'object' || value === null) {
        return undefined;
    }
    const condition = conditions.find((name) => name in value);
    return condition === undefined ? undefined : targetOf(Reflect.get(value, condition));
}

// value: the exports of a member, each a subpath and its target, a bare target standing for the subpath `.`.
export function exportsOf(member: Member): readonly (readonly [string, string])[] {
    const keys = keysOf(member.exports);
    const subpaths: readonly (readonly [string, unknown])[] =
        keys.length > 0 && keys.every((key) => key.startsWith('.'))
            ? keys.map((key) => [key, fieldOf(member.exports, key)] as const)
            : [['.', member.exports]];
    return subpaths.flatMap(([subpath, value]) => {
        const target = targetOf(value);
        return target === undefined ? [] : [[subpath, target] as const];
    });
}

// value: a path with its `.` and `..` walked, as a path from the root; one that climbs above the root keeps its `..`.
export function normal(path: string): string {
    const parts: string[] = [];
    for (const part of path.split('/')) {
        if (part === '..' && parts.length > 0 && parts.at(-1) !== '..') {
            parts.pop();
        } else if (part !== '.' && part !== '') {
            parts.push(part);
        }
    }
    return parts.join('/');
}

function patterned(
    subpaths: readonly (readonly [string, string])[],
    subpath: string,
): string | undefined {
    const matching = subpaths
        .filter(([key]) => key.includes('*'))
        .map(([key, target]) => {
            const [prefix = '', suffix = ''] = key.split('*');
            return { prefix, suffix, target };
        })
        .filter(
            ({ prefix, suffix }) =>
                subpath.startsWith(prefix) &&
                subpath.endsWith(suffix) &&
                subpath.length >= prefix.length + suffix.length,
        )
        .toSorted((left, right) => right.prefix.length - left.prefix.length);
    const best = matching[0];
    if (best === undefined) {
        return undefined;
    }
    return best.target.replaceAll(
        '*',
        subpath.slice(best.prefix.length, subpath.length - best.suffix.length),
    );
}

// value: the file a subpath of a member lands on, as the bundler resolves its exports: the exact subpath first, then
// the pattern with the longest prefix; none when the member does not export it.
export function exported(member: Member, subpath: string): string | undefined {
    const subpaths = exportsOf(member);
    const target = subpaths.find(([key]) => key === subpath)?.[1] ?? patterned(subpaths, subpath);
    return target === undefined ? undefined : normal(`${member.folder}/${target}`);
}
