import type { Fixture } from '../../__setup__/bites.ts';

const apart = "tier R's harness is a test's, and no product or emulator file imports it";
const alone = "tier R's harness imports no member of the workspace";
const read = "only tier R's harness reads the box it is in";
const declares = 'a test of tier R does nothing outside real.describe';
const once = 'a box asked for one name could not tell which it ran';
const held = 'a test of tier R takes its folders from box.folder()';
const marks = 'only .github/workflows/real.yaml marks a runner as a throwaway guest';
const mark = 'marked for TIER-R by amendment 61';

const head = "import { real } from '../../cell/src/index.ts';\n";

export const fixturesR01: readonly Fixture[] = [
    {
        rule: 'R-01',
        breaks: 'a product file that imports the harness by its name',
        patch: { 'core/engine/host/host.ts': "import { real } from '@spwn/test/cell';\n" },
        says: [`core/engine/host/host.ts: imports @spwn/test/cell: ${apart}`],
    },
    {
        rule: 'R-01',
        breaks: "the emulator's own test that imports the harness by a path",
        patch: {
            'packages/test/specs/emulator/state.test.ts':
                "import { test } from 'bun:test';\nimport { real } from '../../cell/src/index.ts';\n",
        },
        says: [`packages/test/specs/emulator/state.test.ts: imports ../../cell/src/index.ts: ${apart}`],
    },
];

export const fixturesR02: readonly Fixture[] = [
    {
        rule: 'R-02',
        breaks: 'the harness that imports a member by its name',
        patch: { 'packages/test/cell/src/real.ts': "import '@spwn/test/double';\n" },
        says: [`packages/test/cell/src/real.ts: imports @spwn/test/double: ${alone}`],
    },
    {
        rule: 'R-02',
        breaks: 'the harness that imports a file of the product by a path',
        patch: { 'packages/test/cell/src/real.ts': "import '../../../../core/core.ts';\n" },
        says: [`packages/test/cell/src/real.ts: imports ../../../../core/core.ts: ${alone}`],
    },
];

export const fixturesR03: readonly Fixture[] = [
    {
        rule: 'R-03',
        breaks: "a proof of the root that reads the box's folder",
        patch: { 'specs/port/reads.test.ts': "export const inside = '/run/spwn-box/box.json';\n" },
        says: [`specs/port/reads.test.ts: line 1 names /run/spwn-box: ${read}`],
    },
    {
        rule: 'R-03',
        breaks: "a product file that builds a path into the box's folder",
        patch: {
            'core/engine/host/host.ts':
                'export const said = (name: string) => `/run/spwn-box/${name}`;\n',
        },
        says: [`core/engine/host/host.ts: line 1 names /run/spwn-box: ${read}`],
    },
];

export const fixturesR04: readonly Fixture[] = [
    {
        rule: 'R-04',
        breaks: 'a test of tier R that calls a function at its top',
        patch: {
            'packages/test/specs/cell/box.real.test.ts': `${head}const started = Date.now();\nreal.describe('box', { on: ['linux'] }, () => {\n    test('one', () => {});\n});\n`,
        },
        says: [`packages/test/specs/cell/box.real.test.ts: line 2 runs as the file loads: ${declares}`],
    },
    {
        rule: 'R-04',
        breaks: 'a test of tier R that registers a hook outside real.describe',
        patch: {
            'packages/test/specs/cell/box.real.test.ts': `${head}afterEach(() => {});\nreal.describe('box', { on: ['linux'] }, () => {\n    test('one', () => {});\n});\n`,
        },
        says: [`packages/test/specs/cell/box.real.test.ts: line 2 runs as the file loads: ${declares}`],
    },
];

export const fixturesR05: readonly Fixture[] = [
    {
        rule: 'R-05',
        breaks: 'a test of tier R that declares one name twice',
        patch: {
            'packages/test/specs/cell/box.real.test.ts': `${head}real.describe('box', { on: ['linux'] }, () => {\n    test('one', () => {});\n    test('one', () => {});\n});\n`,
        },
        says: [`packages/test/specs/cell/box.real.test.ts: line 4 declares 'one' twice in 'box': ${once}`],
    },
    {
        rule: 'R-05',
        breaks: 'a test of tier R that declares one name twice in an inner describe',
        patch: {
            'packages/test/specs/cell/box.real.test.ts': `${head}real.describe('box', { on: ['linux'] }, () => {\n    test('one', () => {});\n    describe('inner', () => {\n        test('one', () => {});\n        test('one', () => {});\n    });\n});\n`,
        },
        says: [`packages/test/specs/cell/box.real.test.ts: line 6 declares 'inner' 'one' twice in 'box': ${once}`],
    },
];

export const fixturesR06: readonly Fixture[] = [
    {
        rule: 'R-06',
        breaks: 'a test of tier R that makes a temporary folder of its own',
        patch: {
            'packages/test/specs/cell/box.real.test.ts': `import { mkdtempSync } from 'node:fs';\n${head}real.describe('box', { on: ['linux'] }, () => {\n    test('one', () => {\n        mkdtempSync('/tmp/held-');\n    });\n});\n`,
        },
        says: [
            `packages/test/specs/cell/box.real.test.ts: line 1 names mkdtempSync: ${held}`,
            `packages/test/specs/cell/box.real.test.ts: line 5 names mkdtempSync: ${held}`,
            `packages/test/specs/cell/box.real.test.ts: line 5 names /tmp/held-: ${held}`,
        ],
    },
    {
        rule: 'R-06',
        breaks: 'a file of __setup__ a test of tier R imports that takes the temporary folder of the host',
        patch: {
            'packages/test/specs/cell/__setup__/held.ts':
                "import { tmpdir } from 'node:os';\nexport const held = (): string => tmpdir();\n",
            'packages/test/specs/cell/box.real.test.ts': `import { held } from './__setup__/held.ts';\n${head}real.describe('box', { on: ['linux'] }, () => {\n    test('one', () => {\n        held();\n    });\n});\n`,
        },
        says: [
            `packages/test/specs/cell/__setup__/held.ts: line 1 names tmpdir: ${held}`,
            `packages/test/specs/cell/__setup__/held.ts: line 2 names tmpdir: ${held}`,
        ],
    },
    {
        rule: 'R-06',
        breaks: 'a file of __setup__ reached through another that takes the temporary folder of the host',
        patch: {
            'packages/test/specs/cell/__setup__/held.ts':
                "import { temporary } from './temporary.ts';\nexport const held = (): string => temporary();\n",
            'packages/test/specs/cell/__setup__/temporary.ts':
                "import { mkdtempSync } from 'node:fs';\nexport const temporary = (): string => mkdtempSync('held-');\n",
            'packages/test/specs/cell/box.real.test.ts': `import { held } from './__setup__/held.ts';\n${head}real.describe('box', { on: ['linux'] }, () => {\n    test('one', () => {\n        held();\n    });\n});\n`,
        },
        says: [
            `packages/test/specs/cell/__setup__/temporary.ts: line 1 names mkdtempSync: ${held}`,
            `packages/test/specs/cell/__setup__/temporary.ts: line 2 names mkdtempSync: ${held}`,
        ],
    },
];

export const fixturesR07: readonly Fixture[] = [
    {
        rule: 'R-07',
        breaks: "a script of the harness that writes the CI runner's mark",
        patch: {
            'packages/test/cell/src/linux/run.sh': `echo 'github-actions throwaway runner, ${mark}, 2026-12-02' >/var/tmp/spwn-proof-guest\n`,
        },
        says: [`packages/test/cell/src/linux/run.sh: says ${mark}: ${marks}`],
    },
    {
        rule: 'R-07',
        breaks: "the Makefile that writes the CI runner's mark",
        patch: { Makefile: `mark:\n\techo 'github-actions throwaway runner, ${mark}, 2026-12-02'\n` },
        says: [`Makefile: says ${mark}: ${marks}`],
    },
];
