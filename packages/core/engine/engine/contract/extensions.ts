import type { Reads } from '../../../kernel/call/call.ts';
import { notFound } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { wire } from '../../../kernel/schema/schema.ts';

// value: a page an extension gives: the icon and the place the tree lists it under, its layout, the call that answers
// it, and the code that draws its body, absent for a page whose body is blocks.
export type ListedPage = {
    readonly call: string;
    readonly code?: string;
    readonly icon: string;
    readonly id: string;
    readonly order: number;
    readonly pattern: string;
    readonly title: string;
};

// value: one extension of this build, as a host or a person reads it: every name is an open string given by the
// extension itself, and this contract names none; `living`, or `outline` for one that is listed and not written.
export type ListedExtension = {
    readonly calls: readonly string[];
    readonly checks: readonly string[];
    readonly grants: readonly string[];
    readonly histories: readonly string[];
    readonly jobs: readonly string[];
    readonly keys: readonly string[];
    readonly kinds: readonly string[];
    readonly name: string;
    readonly pages: readonly ListedPage[];
    readonly status: string;
    readonly summary: string;
};

export type Build = { readonly extensions: readonly ListedExtension[] };

const page = wire.document('Page', {
    id: wire.text(),
    title: wire.text(),
    icon: wire.text(),
    order: wire.integer(),
    pattern: wire.text(),
    call: wire.text(),
    code: wire.sometimes(wire.text()),
});

const extension = wire.document('Extension', {
    name: wire.text(),
    summary: wire.text(),
    status: wire.text(),
    grants: wire.list(wire.text()),
    kinds: wire.list(wire.text()),
    calls: wire.list(wire.text()),
    keys: wire.list(wire.text()),
    pages: wire.list(page),
    checks: wire.list(wire.text()),
    jobs: wire.list(wire.text()),
    histories: wire.list(wire.text()),
});

export const noExtension = new Mode({
    code: 'engine.no-extension',
    repair: 'run `spwn extensions list` to read the names',
    type: notFound,
    when: 'this build holds no extension of that name',
});

export const extensionsOf: Reads<Readonly<Record<never, never>>, Build> = {
    answers: wire.document('Build', { extensions: wire.list(extension) }),
    errors: [],
    example: 'extensions list',
    // value: a build holds the same extensions while it runs, so its age only bounds what nobody foresaw.
    fresh: { after: ['extensions.*'], most: 300 },
    inputs: {},
    mark: 'reads',
    name: 'extensions.list',
    scope: 'never',
    summary: 'List the extensions this build holds, and what each one adds.',
};

// value: the extension asked for, by the name it gives itself.
const named = {
    extension: {
        help: 'the name of an extension of this build, as extensions list says it',
        how: 'argument',
    },
} as const;

export const extensionOf: Reads<typeof named, ListedExtension> = {
    answers: extension,
    errors: [noExtension],
    example: 'extensions show example',
    inputs: named,
    mark: 'reads',
    name: 'extensions.show',
    scope: 'never',
    summary: 'Show one extension of this build, and what it adds.',
};
