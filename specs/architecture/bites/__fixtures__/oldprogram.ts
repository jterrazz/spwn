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
