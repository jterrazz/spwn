import type { Context } from '../../../kernel/confirmation/context.ts';
import {
    Document,
    label,
    link,
    object,
    optional,
    pattern,
    required,
    string,
} from '../../../kernel/schema/schema.ts';

// value: a shared source this Mac follows, as the memory keeps it: the name its files are given, the address its
// repository is reached at, the folder of that repository its files are under, and the commit its copy stands at.
export type Source = {
    readonly address: string;
    readonly clone?: string;
    readonly commit: string;
    readonly folder?: string;
    readonly name: string;
};

const nameType = string(pattern('^[a-z][a-z0-9-]*$', 'a name in kebab-case'));
const addressType = string(
    pattern('^(https://|ssh://|[A-Za-z0-9._-]+@)', 'an address over https or ssh'),
);
const folderType = string();
const commitType = string(pattern('^[0-9a-f]{40,64}$', 'a commit'));
const cloneType = string(pattern('^/', 'an absolute path'));

const sourceRoot = object(
    'a shared source',
    'A repository this Mac follows, and the commit its copy stands at.',
    {
        name: required(nameType, 'the name its files are given, @<name>/...', label),
        address: required(addressType, 'the address its repository is reached at', link),
        folder: optional(
            folderType,
            'the folder of the repository its files are under; its root when absent',
            label,
        ),
        commit: required(commitType, 'the commit its copy stands at', label),
        clone: optional(
            cloneType,
            'the absolute path of the clone the owner keeps it in; a copy of the program’s when absent',
            label,
        ),
    },
);

export const sourceDocument = new Document({
    address: 'packages/core/engine/engine/README.md',
    kind: 'source',
    root: sourceRoot,
});

// value: the shared sources this Mac follows, one record each of the memory, which the engine keeps for the Library a
// program lists beside it: a primitive keeps no record of another brick's noun, so the engine keeps this one.
export type Sources = {
    // invariant: a source is written in one step with what the memory holds: one of that name at another address is
    // never written over (errTaken), and the same one is written as it is now.
    readonly follow: (context: Context, source: Source) => Promise<void>;
    readonly forget: (context: Context, name: string) => Promise<void>;
    readonly get: (
        context: Context,
        name: string,
    ) => Promise<readonly [Source | undefined, boolean]>;
    readonly list: (context: Context) => Promise<readonly Source[]>;
};

export const errTaken = new Error('a source of that name is followed at another address');
