import type { Fixture } from '../../__setup__/bites.ts';

const kernelBlocks = 'core/kernel/page/block.ts';
const apiBlocks = 'core/extension/blocks.ts';

const oneList = 'the blocks are one list in the kernel and the API';

// value: the oracle's fixtures of P-03 (`p03_blocked_test.go`), under their names: the Go kernel's `block()` methods
// are the kernel's list `kinds`, and the package `@spwn/extension` is the API's `Block`.
export const fixturesP03: readonly Fixture[] = [
    {
        rule: 'P-03',
        breaks: 'a block the kernel writes and the package does not read',
        patch: {
            [kernelBlocks]: "export const kinds: readonly string[] = ['notice', 'wall'];\n",
            [apiBlocks]: "export type Block =\n    | { readonly kind: 'notice' };\n\nexport type Other = 1;\n",
        },
        says: [`${apiBlocks}: reads no block \`wall\`, which core/kernel/page writes: ${oneList}`],
    },
    {
        rule: 'P-03',
        breaks: 'a block the package reads and the kernel does not write',
        patch: {
            [apiBlocks]: "export type Block = { readonly kind: 'wall' };\n\nexport type Other = 1;\n",
        },
        says: [
            `${apiBlocks}: reads the block \`wall\`, which core/kernel/page does not write: ${oneList}`,
        ],
    },
    {
        rule: 'P-03',
        breaks: 'a face that declares a block of its own',
        patch: {
            'app/desktop/src/application/page/block.ts':
                "export type Block =\n    | { readonly kind: 'cards' };\n",
        },
        says: [
            'app/desktop/src/application/page/block.ts: declares a `Block` of its own: a face imports it from the API, and what it needs is added to core/kernel/page first',
        ],
    },
    {
        rule: 'P-03',
        breaks: 'a face that declares a tree of its own',
        patch: {
            'app/desktop/src/application/gateway/engine.ts':
                'export type Navigation = {\n    readonly machine: readonly string[];\n};\n',
        },
        says: [
            'app/desktop/src/application/gateway/engine.ts: declares a `Navigation` of its own: a face imports it from the API, and what it needs is added to core/kernel/page first',
        ],
    },
    {
        rule: 'P-03',
        breaks: 'a face that declares a read of a page of its own',
        patch: {
            'app/desktop/src/application/gateway/engine.ts':
                "export type PageRead =\n    | { readonly state: 'absent' };\n",
        },
        says: [
            'app/desktop/src/application/gateway/engine.ts: declares a `PageRead` of its own: a face imports it from the API, and what it needs is added to core/kernel/page first',
        ],
    },
    {
        rule: 'P-03',
        breaks: 'a face of the engine that declares a read of a page of its own',
        patch: {
            'app/engine/paged.ts': "export type PageRead =\n    | { readonly state: 'absent' };\n",
        },
        says: [
            'app/engine/paged.ts: declares a `PageRead` of its own: a face imports it from the API, and what it needs is added to core/kernel/page first',
        ],
    },
    {
        rule: 'P-03',
        breaks: "the command line that declares a document of a page beside its terminal's cells",
        patch: {
            'app/cli/presentation/ui/view.ts':
                "export type Cell = { readonly text: string };\n\nexport type PageDocument = { readonly title: string };\n",
        },
        says: [
            'app/cli/presentation/ui/view.ts: declares a `PageDocument` of its own: a face imports it from the API, and what it needs is added to core/kernel/page first',
        ],
    },
];

// value: the kernel and the API that say the same blocks, and the command line's terminal, whose own `Block` and
// `Cell` are no page's, which P-03 leaves be.
export const blockedKept: Readonly<Record<string, string>> = {
    [kernelBlocks]: "export const kinds: readonly string[] = ['notice', 'split'];\n",
    [apiBlocks]:
        "export type Block =\n    | { readonly kind: 'notice' }\n    | { readonly kind: 'split'; readonly main: readonly Block[] };\n",
    'app/cli/presentation/ui/view.ts':
        "export type Cell = { readonly text: string };\n\nexport type Block = { readonly kind: 'lines' };\n",
};
