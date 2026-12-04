import type { Fixture } from '../../__setup__/bites.ts';

const kernelTree = 'core/kernel/page/navigation.ts';
const apiTree = 'core/extension/navigation.ts';

const oneShape = 'the tree is one shape in the kernel and the API';

function shape(name: string, ...keys: readonly string[]): string {
    return `export type ${name} = {\n${keys.map((key) => `    readonly ${key};`).join('\n')}\n};\n`;
}

function apart(api: string, kernel: string, reads: string, writes: string): string {
    return `${apiTree}: \`${api}\` reads the keys [${reads}], and \`${kernel}\` of core/kernel/page writes [${writes}]: ${oneShape}`;
}

function typed(api: string, kernel: string, key: string, reads: string, writes: string): string {
    return `${apiTree}: \`${api}\` reads \`${key}\` as ${reads}, and \`${kernel}\` of core/kernel/page writes it as ${writes}: ${oneShape}`;
}

// value: the kernel and the API that say every shape of the tree under the same keys and types, the kernel's
// `undefined` and `readonly` and the API's `Record` of the spaces said apart, which P-04 leaves be.
export const treedKept: Readonly<Record<string, string>> = {
    [kernelTree]: `${shape('Entry', 'label: string', 'note?: Note | undefined')}${shape('Group', 'entries: readonly Entry[]')}${shape('Navigation', 'agent: readonly Group[]', 'inbox?: undefined | Inbox', 'machine: readonly Group[]', 'os: readonly Group[]')}`,
    [apiTree]: `${shape('NavigationEntry', 'label: string', 'note?: NavigationNote')}${shape('NavigationGroup', 'entries: readonly NavigationEntry[]')}export type Navigation<Spaces extends string = 'machine'> = Readonly<\n    Record<Spaces, readonly NavigationGroup[]>\n> & {\n    readonly inbox?: NavigationInbox;\n};\n`,
};

// value: the oracle's fixtures of P-04 (`p04_treed_test.go`), under their names: the Go kernel's `navigation.go` is the
// kernel's `navigation.ts`, and the package `@spwn/extension` is the API's `navigation.ts`.
export const fixturesP04: readonly Fixture[] = [
    {
        rule: 'P-04',
        breaks: 'a key of an entry the kernel writes and the package does not read',
        patch: {
            [kernelTree]: shape('Entry', 'label: string', 'page: string'),
            [apiTree]: shape('NavigationEntry', 'label: string'),
        },
        says: [apart('NavigationEntry', 'Entry', 'label', 'label page')],
    },
    {
        rule: 'P-04',
        breaks: 'a place the package reads and the kernel does not write',
        patch: { [apiTree]: shape('NavigationPlace', 'entry: string') },
        says: [apart('NavigationPlace', 'Place', 'entry', '')],
    },
    {
        rule: 'P-04',
        breaks: 'a way back the kernel may leave out and the package always reads',
        patch: {
            [kernelTree]: shape('Back', 'label: string', 'page?: string'),
            [apiTree]: shape('NavigationBack', 'label: string', 'page: string'),
        },
        says: [typed('NavigationBack', 'Back', 'page', 'string', 'string (may be left out)')],
    },
    {
        rule: 'P-04',
        breaks: 'a count of what waits the package reads as a text',
        patch: {
            [kernelTree]: shape('Waiting', 'inbox: number', 'settings: number'),
            [apiTree]: shape('NavigationWaiting', 'inbox: string', 'settings: number'),
        },
        says: [typed('NavigationWaiting', 'Waiting', 'inbox', 'string', 'number')],
    },
    {
        rule: 'P-04',
        breaks: 'an inbox whose waits the package does not read',
        patch: {
            [kernelTree]: shape('Inbox', 'needs: readonly Entry[]', 'waits: readonly Entry[]'),
            [apiTree]: shape('NavigationInbox', 'needs: readonly string[]'),
        },
        says: [apart('NavigationInbox', 'Inbox', 'needs', 'needs waits')],
    },
    {
        rule: 'P-04',
        breaks: 'a navigation that reads a key beside the three spaces the kernel does not write',
        patch: {
            [kernelTree]: shape('Navigation', 'agent: readonly Group[]', 'machine: readonly Group[]', 'os: readonly Group[]'),
            [apiTree]:
                'export type Navigation = Readonly<Record<Space, readonly string[]>> & {\n    readonly inbox?: number;\n};\n',
        },
        says: [apart('Navigation', 'Navigation', 'agent inbox machine os', 'agent machine os')],
    },
    {
        rule: 'P-04',
        breaks: 'a listed page whose reading the package does not read',
        patch: {
            [kernelTree]: shape('Listed', 'page: string', 'reading?: Line | undefined', 'title: string'),
            [apiTree]: shape('ListedPage', 'page: string', 'title: string'),
        },
        says: [apart('ListedPage', 'Listed', 'page title', 'page reading title')],
    },
    {
        rule: 'P-04',
        breaks: 'a reading whose state the package always reads',
        patch: {
            [kernelTree]: shape('Line', 'says: string', 'state?: Stamp | undefined'),
            [apiTree]: shape('PageLine', 'says: string', 'state: Stamp'),
        },
        says: [typed('PageLine', 'Line', 'state', 'Stamp', 'Stamp (may be left out)')],
    },
];
