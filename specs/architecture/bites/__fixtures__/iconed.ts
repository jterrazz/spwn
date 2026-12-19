import { accountsMore, manifest } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

const kernelIcons = 'core/kernel/page/icon.ts';
const apiIcons = 'core/extension/values.ts';
const accounts = 'extensions/accounts/extension.yaml';
const awake = 'extensions/awake/extension.yaml';

const oneList = 'the icons are one list in the kernel and the API';

function icons(...words: readonly string[]): string {
    return `export type Icon =\n${words.map((word) => `    | '${word}'`).join('\n')};\n`;
}

function accountsPage(page: string): string {
    return manifest('accounts', accountsMore, `pages:\n    - {${page}}\n`);
}

const signIns = 'id: sign-ins, title: Sign-ins, icon: key, order: 1, pattern: table, call: accounts.list, blocks: true';

function awakePage(page: string): string {
    return `extension: awake\nsummary: 'It is awake.'\napi: 0\nstatus: outline\nspace: machine\npages:\n    - {${page}}\n`;
}

const awakeShown = 'id: awake, title: Awake, icon: layers, order: 2, pattern: dashboard, call: awake.show, blocks: true';

// value: the kernel and the API that say the same two icons, a living extension and an outline that each give a page
// with an icon of the list and a place of its own, which P-06 leaves be.
export const iconedKept: Readonly<Record<string, string>> = {
    [kernelIcons]: icons('key', 'layers'),
    [apiIcons]: icons('key', 'layers'),
    [accounts]: accountsPage(signIns),
    [awake]: awakePage(awakeShown),
};

function iconed(patch: Readonly<Record<string, string>>): Readonly<Record<string, string>> {
    return { ...iconedKept, ...patch };
}

// value: the oracle's fixtures of P-06 (`p06_iconed_test.go`), under their names: the Go kernel's `Icon` constants are
// the kernel's `Icon` union, and the package `@spwn/extension` is the API's.
export const fixturesP06: readonly Fixture[] = [
    {
        rule: 'P-06',
        breaks: 'an icon the kernel draws and the package does not read',
        patch: iconed({ [kernelIcons]: icons('key', 'layers', 'plug') }),
        says: [`${apiIcons}: reads no icon \`plug\`, which core/kernel/page draws: ${oneList}`],
    },
    {
        rule: 'P-06',
        breaks: 'an icon the package reads and the kernel does not draw',
        patch: iconed({ [apiIcons]: "export type Icon = 'key' | 'layers' | 'sun';\n" }),
        says: [`${apiIcons}: reads the icon \`sun\`, which core/kernel/page does not draw: ${oneList}`],
    },
    {
        rule: 'P-06',
        breaks: 'a page that says an icon no face draws',
        patch: iconed({ [accounts]: accountsPage(signIns.replace('icon: key', 'icon: rocket')) }),
        says: [`${accounts}: the page sign-ins says the icon "rocket", which is none of [key layers]`],
    },
    {
        rule: 'P-06',
        breaks: 'a page that says no icon',
        patch: iconed({ [accounts]: accountsPage(signIns.replace(' icon: key,', '')) }),
        says: [`${accounts}: the page sign-ins says the icon "", which is none of [key layers]`],
    },
    {
        rule: 'P-06',
        breaks: 'an outline whose page says an icon no face draws',
        patch: iconed({ [awake]: awakePage(awakeShown.replace('icon: layers', 'icon: moon')) }),
        says: [`${awake}: the page awake says the icon "moon", which is none of [key layers]`],
    },
    {
        rule: 'P-06',
        breaks: 'an outline whose page says no title',
        patch: iconed({ [awake]: awakePage(awakeShown.replace('title: Awake, ', '')) }),
        says: [`${awake}: the page awake says no title: the tree lists a page by its title`],
    },
    {
        rule: 'P-06',
        breaks: 'a page that says no place in the tree',
        patch: iconed({ [accounts]: accountsPage(signIns.replace(' order: 1,', '')) }),
        says: [`${accounts}: the page sign-ins says no order: a page says its place in the tree, from 1`],
    },
    {
        rule: 'P-06',
        breaks: 'two pages of one space at one place',
        patch: iconed({ [awake]: awakePage(awakeShown.replace('order: 2', 'order: 1')) }),
        says: [
            `${awake}: the page awake is placed at 1, as the page sign-ins of ${accounts}: two pages of the space machine never tie`,
        ],
    },
];
