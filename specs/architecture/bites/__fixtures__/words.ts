import type { Fixture } from '../../__setup__/bites.ts';

const retired = (name: string, word: string): string =>
    `packages/test/double/src/said.ts: line 1 names ${name}: the word ${word} is retired from the package, and the glossary says what stands for it`;

export const fixturesI33: readonly Fixture[] = [
    {
        rule: 'I-33',
        breaks: 'a constant named sandbox',
        patch: { 'packages/test/double/src/said.ts': 'export const sandbox = 1;\n' },
        says: [retired('sandbox', 'sandbox')],
    },
    {
        rule: 'I-33',
        breaks: 'a class named Fake',
        patch: { 'packages/test/double/src/said.ts': 'export class Fake {}\n' },
        says: [retired('Fake', 'fake')],
    },
    {
        rule: 'I-33',
        breaks: 'a function whose camelCase holds kit',
        patch: { 'packages/test/double/src/said.ts': 'export function kitOf(): number {\n    return 1;\n}\n' },
        says: [retired('kitOf', 'kit')],
    },
    {
        rule: 'I-33',
        breaks: 'a plural world in a screaming name',
        patch: { 'packages/test/double/src/said.ts': 'export const OPEN_WORLDS = 1;\n' },
        says: [retired('OPEN_WORLDS', 'worlds')],
    },
    {
        rule: 'I-33',
        breaks: 'a simulated name, whatever its ending',
        patch: { 'packages/test/double/src/said.ts': 'export const simulatedClock = 1;\n' },
        says: [retired('simulatedClock', 'simulated')],
    },
    {
        rule: 'I-33',
        breaks: 'a mock, a stub and a shim among the names of a module',
        patch: {
            'packages/test/double/src/said.ts':
                'export const mock = 1;\nexport const stub = 2;\nexport const shim = 3;\n',
        },
        says: [
            'packages/test/double/src/said.ts: line 1 names mock: the word mock is retired from the package, and the glossary says what stands for it',
            'packages/test/double/src/said.ts: line 2 names stub: the word stub is retired from the package, and the glossary says what stands for it',
            'packages/test/double/src/said.ts: line 3 names shim: the word shim is retired from the package, and the glossary says what stands for it',
        ],
    },
];

export const wordsKept = {
    'packages/test/double/src/said.ts':
        "export const toolkit = 'a world, a kit and a sandbox, said in a string';\n// a world of fakes, in a comment\nexport const bin = 1;\n",
};
