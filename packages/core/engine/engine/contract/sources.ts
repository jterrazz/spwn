import type { Context } from '../../../kernel/confirmation/context.ts';
import {
    arm,
    Document,
    label,
    link,
    object,
    optional,
    pattern,
    required,
    rule,
    string,
} from '../../../kernel/schema/schema.ts';

// value: a shared source this Mac follows at an address: the name its files are given, the address its repository is
// reached at, the folder of that repository its files are under, and the commit its copy stands at.
export type Shared = {
    readonly address: string;
    readonly commit: string;
    readonly folder?: string;
    readonly name: string;
};

// value: a folder of this Mac the owner opened: the name its files are given, and where it stands. Its files are read
// as they are, so no commit is kept. `given` says the path is still the one v0.2.0 was given, whose real path nothing
// recorded yet: any other is the real path of the folder when it was opened.
export type Opened = { readonly given?: true; readonly name: string; readonly path: string };

// value: a source as the memory keeps it, one or the other.
export type Source = Opened | Shared;

const nameType = string(pattern('^[a-z][a-z0-9-]*$', 'a name in kebab-case'));
const addressType = string(
    pattern('^(https://|ssh://|[A-Za-z0-9._-]+@)', 'an address over https or ssh'),
);
const folderType = string();
const commitType = string(pattern('^[0-9a-f]{40,64}$', 'a commit'));
const pathType = string(pattern('^/', 'an absolute path'));

const place = { id: 'place', says: 'stands at one address or at one path of this Mac' };

const sourceRoot = object(
    'a source',
    'A repository this Mac follows, and the commit its copy stands at, or a folder of this Mac, read as it is.',
    {
        name: required(nameType, 'the name its files are given, @<name>/...', label),
        address: arm(place, addressType, 'the address its repository is reached at', link),
        path: arm(place, pathType, 'the absolute path of the folder, on this Mac', label),
        given: arm(
            place,
            pathType,
            'the absolute path v0.2.0 was given, until the folder is first read and its real path takes its place',
            label,
        ),
        folder: optional(
            folderType,
            'the folder of the repository its files are under; its root when absent',
            label,
        ),
        commit: optional(commitType, 'the commit its copy stands at, for an address', label),
    },
    rule('commit', 'commit', ({ address, commit }) =>
        (address === undefined) === (commit === undefined)
            ? ''
            : 'an address has the commit its copy stands at, and a folder has none',
    ),
);

export const sourceDocument = new Document({
    address: 'packages/core/engine/engine/README.md',
    kind: 'source',
    root: sourceRoot,
});

// value: the sources this Mac follows, one record each of the memory, which the engine keeps for the Library a
// program lists beside it: a primitive keeps no record of another brick's noun, so the engine keeps this one.
export type Sources = {
    // invariant: a source is written in one step with what the memory holds: one of that name at another place is
    // never written over (errTaken), but for the folder at `gone`, which its caller saw no longer stands.
    readonly follow: (context: Context, source: Source, gone?: string) => Promise<void>;
    readonly forget: (context: Context, name: string) => Promise<void>;
    readonly get: (
        context: Context,
        name: string,
    ) => Promise<readonly [Source | undefined, boolean]>;
    readonly list: (context: Context) => Promise<readonly Source[]>;
    // invariant: a folder still at the path v0.2.0 was given takes its real path, once and in one step: one removed or
    // recorded otherwise meanwhile is left as it is.
    readonly settle: (context: Context, source: Opened, real: string) => Promise<void>;
};

export const errTaken = new Error('a source of that name stands at another place');
