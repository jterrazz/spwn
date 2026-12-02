import type { Fixture } from '../../__setup__/bites.ts';
import { listFile, released, standing, stood } from '../../__setup__/rules/oldprogram.ts';

const unlisted = `names the old program: remove the words, or list the file in ${listFile} with the lot that clears it`;

export const fixturesI33: readonly Fixture[] = [
    {
        rule: 'I-33',
        breaks: 'a page that names the old program by its name',
        patch: { 'docs/guides/old.md': `# Old\n\nThe ${stood} runs it.\n` },
        says: [`docs/guides/old.md: ${unlisted}`],
    },
    {
        rule: 'I-33',
        breaks: 'a brick that names the program it replaces, in any case',
        patch: {
            'core/machine/machine/README.md': `Beside the ${released.toUpperCase()} it runs.\n`,
            [standing[0] ?? '']: `export const stands = '${stood}';\n`,
        },
        says: [`core/machine/machine/README.md: ${unlisted}`],
    },
    {
        rule: 'I-33',
        breaks: 'a name of the old program run into an identifier in camel case',
        patch: { 'core/zz/home.ts': `export const ${stood}Home = 1;\n` },
        says: [`core/zz/home.ts: ${unlisted}`],
    },
    {
        rule: 'I-33',
        breaks: 'a name of the old program run into an identifier in snake case',
        patch: { 'core/zz/home.ts': `export const ${stood}_home = 1;\n` },
        says: [`core/zz/home.ts: ${unlisted}`],
    },
    {
        rule: 'I-33',
        breaks: 'a name of the old program run into a constant in capitals',
        patch: { 'core/zz/home.ts': `export const ${stood.toUpperCase()}_HOME = 1;\n` },
        says: [`core/zz/home.ts: ${unlisted}`],
    },
    {
        rule: 'I-33',
        breaks: 'a name of the old program in the plural',
        patch: { 'docs/guides/old.md': `The ${stood}s are gone.\n` },
        says: [`docs/guides/old.md: ${unlisted}`],
    },
    {
        rule: 'I-33',
        breaks: 'a file whose path names the old program and whose text does not',
        patch: { [`core/zz/${stood}/${stood}.ts`]: 'export const kept = 1;\n' },
        says: [`core/zz/${stood}/${stood}.ts: ${unlisted}`],
    },
    {
        rule: 'I-33',
        breaks: 'a drafts folder below the root, which is no draft of the repository',
        patch: { 'core/zz/__drafts__/old.md': `The ${stood} runs it.\n` },
        says: [`core/zz/__drafts__/old.md: ${unlisted}`],
    },
    {
        rule: 'I-33',
        breaks: 'a built folder below the root, which is no build of the repository',
        patch: { 'core/zz/dist/old.md': `The ${stood} runs it.\n` },
        says: [`core/zz/dist/old.md: ${unlisted}`],
    },
    {
        rule: 'I-33',
        breaks: 'a listed file that names the old program no more',
        patch: {
            'docs/guides/old.md': '# Old\n',
            [listFile]: 'docs/guides/old.md GO-DELETE\n',
        },
        says: [
            `${listFile}: docs/guides/old.md names the old program no more (GO-DELETE): remove its line`,
        ],
    },
    {
        rule: 'I-33',
        breaks: 'a line of the list with no lot, and a file listed twice',
        patch: {
            'docs/guides/old.md': `The ${stood} runs it.\n`,
            [listFile]: 'docs/guides/old.md\ndocs/guides/old.md GO-DELETE\ndocs/guides/old.md GO-DELETE\n',
        },
        says: [
            `${listFile}:1: \`docs/guides/old.md\` is no \`<path> <lot>\`, the lot being the one that clears it`,
            `${listFile}:3: docs/guides/old.md is listed twice`,
        ],
    },
];
