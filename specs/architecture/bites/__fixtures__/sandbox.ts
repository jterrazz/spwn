import type { Fixture } from '../../__setup__/bites.ts';

const apart = "tier R's harness is a test's, and no product or emulator file imports it";
const alone = "tier R's harness imports no member of the workspace";
const read = "only tier R's harness reads the box it is in";
const declares = 'a real suite does nothing outside its describe';
const once = 'a cell asked for one name could not tell which it ran';
const held = 'a real suite takes its folders from its service';
const marks = 'only .github/workflows/real.yaml marks a runner as a throwaway guest';
const mark = 'marked for TIER-R by amendment 61';

const suite = 'packages/test/specs/cell/box/box.spec.ts';
const head = "import { integration } from '../cell.specification.ts';\n";

// value: a contract specification and one of its suites, which a contract alone holds to R-04 and R-06.
const contracted = {
    'packages/test/specs/contract/contract.specification.ts':
        "import { contract } from '../../cell/src/service.ts';\nimport { specification } from '../../specification/specification.ts';\n\nexport const { integration } = specification.integration({ services: { vm: contract() } });\n",
};
const contractSuite = 'packages/test/specs/contract/kept/kept.spec.ts';
const contractHead = "import { integration } from '../contract.specification.ts';\n";

export const fixturesR01: readonly Fixture[] = [
    {
        rule: 'R-01',
        breaks: 'a product file that imports the harness by its name',
        patch: { 'packages/core/engine/host/host.ts': "import { cell } from '@spwn/test/cell';\n" },
        says: [`packages/core/engine/host/host.ts: imports @spwn/test/cell: ${apart}`],
    },
    {
        rule: 'R-01',
        breaks: "the emulator's own test that imports the harness by a path",
        patch: {
            'packages/test/specs/emulator/state.test.ts':
                "import { test } from 'bun:test';\nimport { cell } from '../../cell/src/index.ts';\n",
        },
        says: [`packages/test/specs/emulator/state.test.ts: imports ../../cell/src/index.ts: ${apart}`],
    },
];

export const fixturesR02: readonly Fixture[] = [
    {
        rule: 'R-02',
        breaks: 'the harness that imports a member by its name',
        patch: { 'packages/test/cell/src/service.ts': "import '@spwn/test/double';\n" },
        says: [`packages/test/cell/src/service.ts: imports @spwn/test/double: ${alone}`],
    },
    {
        rule: 'R-02',
        breaks: 'the harness that imports a file of the product by a path',
        patch: { 'packages/test/cell/src/service.ts': "import '../../../../packages/core/core.ts';\n" },
        says: [`packages/test/cell/src/service.ts: imports ../../../../packages/core/core.ts: ${alone}`],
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
            'packages/core/engine/host/host.ts':
                'export const said = (name: string) => `/run/spwn-box/${name}`;\n',
        },
        says: [`packages/core/engine/host/host.ts: line 1 names /run/spwn-box: ${read}`],
    },
];

export const fixturesR04: readonly Fixture[] = [
    {
        rule: 'R-04',
        breaks: 'a cell suite that calls a function at its top',
        patch: {
            [suite]: `${head}const started = Date.now();\ndescribe('box', () => {\n    test('one', () => {});\n});\n`,
        },
        says: [`${suite}: line 2 runs as the file loads: ${declares}`],
    },
    {
        rule: 'R-04',
        breaks: 'a cell suite that registers a hook outside its describe',
        patch: {
            [suite]: `${head}afterEach(() => {});\ndescribe('box', () => {\n    test('one', () => {});\n});\n`,
        },
        says: [`${suite}: line 2 runs as the file loads: ${declares}`],
    },
    {
        rule: 'R-04',
        breaks: 'a suite of a contract alone that calls a function at its top',
        patch: {
            ...contracted,
            [contractSuite]: `${contractHead}const started = Date.now();\ndescribe('kept', () => {\n    test('one', () => {});\n});\n`,
        },
        says: [`${contractSuite}: line 2 runs as the file loads: ${declares}`],
    },
];

export const fixturesR05: readonly Fixture[] = [
    {
        rule: 'R-05',
        breaks: 'a cell suite that declares one name twice',
        patch: {
            [suite]: `${head}describe('box', () => {\n    test('one', () => {});\n    test('one', () => {});\n});\n`,
        },
        says: [`${suite}: line 4 declares 'one' twice in 'box': ${once}`],
    },
    {
        rule: 'R-05',
        breaks: 'a cell suite that declares one name twice in an inner describe',
        patch: {
            [suite]: `${head}describe('box', () => {\n    test('one', () => {});\n    describe('inner', () => {\n        test('one', () => {});\n        test('one', () => {});\n    });\n});\n`,
        },
        says: [`${suite}: line 6 declares 'inner' 'one' twice in 'box': ${once}`],
    },
];

export const fixturesR06: readonly Fixture[] = [
    {
        rule: 'R-06',
        breaks: 'a cell suite that makes a temporary folder of its own',
        patch: {
            [suite]: `import { mkdtempSync } from 'node:fs';\n${head}describe('box', () => {\n    test('one', () => {\n        mkdtempSync('/tmp/held-');\n    });\n});\n`,
        },
        says: [
            `${suite}: line 1 names mkdtempSync: ${held}`,
            `${suite}: line 5 names mkdtempSync: ${held}`,
            `${suite}: line 5 names /tmp/held-: ${held}`,
        ],
    },
    {
        rule: 'R-06',
        breaks: 'a file of __setup__ a cell suite imports that takes the temporary folder of the host',
        patch: {
            'packages/test/specs/cell/__setup__/held.ts':
                "import { tmpdir } from 'node:os';\nexport const held = (): string => tmpdir();\n",
            [suite]: `import { held } from '../__setup__/held.ts';\n${head}describe('box', () => {\n    test('one', () => {\n        held();\n    });\n});\n`,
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
            [suite]: `import { held } from '../__setup__/held.ts';\n${head}describe('box', () => {\n    test('one', () => {\n        held();\n    });\n});\n`,
        },
        says: [
            `packages/test/specs/cell/__setup__/temporary.ts: line 1 names mkdtempSync: ${held}`,
            `packages/test/specs/cell/__setup__/temporary.ts: line 2 names mkdtempSync: ${held}`,
        ],
    },
    {
        rule: 'R-06',
        breaks: 'a test file that names a path of the host, held because the specification it imports declares a cell',
        patch: {
            'packages/test/specs/cell/held/held.test.ts': `${head}describe('held', () => {\n    test('one', () => {\n        integration.cell.folder('/home/held');\n    });\n});\n`,
        },
        says: [`packages/test/specs/cell/held/held.test.ts: line 4 names /home/held: ${held}`],
    },
    {
        rule: 'R-06',
        breaks: 'a suite of a contract alone that makes a temporary folder of its own',
        patch: {
            ...contracted,
            [contractSuite]: `import { mkdtempSync } from 'node:fs';\n${contractHead}describe('kept', () => {\n    test('one', () => {\n        mkdtempSync('held-');\n    });\n});\n`,
        },
        says: [
            `${contractSuite}: line 1 names mkdtempSync: ${held}`,
            `${contractSuite}: line 5 names mkdtempSync: ${held}`,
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

const listens =
    'waits for the end of the process, which Bun never tells a test run: use lastingFolder of @spwn/test/run';
const shares =
    'registers afterEach as it loads, which runs for the first file that imports it alone: call onTestFinished where the thing is made';

export const fixturesR08: readonly Fixture[] = [
    {
        rule: 'R-08',
        breaks: 'a proof that waits for the end of its process to remove its folder',
        patch: {
            'packages/core/engine/host/specs/left/left.test.ts':
                "import { rmSync } from 'node:fs';\nprocess.once('exit', () => {\n    rmSync('left');\n});\n",
        },
        says: [`packages/core/engine/host/specs/left/left.test.ts: line 2 ${listens}`],
    },
    {
        rule: 'R-08',
        breaks: 'a shared setup that registers a hook as it loads',
        patch: {
            'packages/core/engine/host/specs/left/__setup__/left.ts': 'afterEach(() => {});\n',
        },
        says: [`packages/core/engine/host/specs/left/__setup__/left.ts: line 1 ${shares}`],
    },
    {
        rule: 'R-08',
        breaks: 'a proof that makes a folder outside the one of its run',
        patch: {
            'packages/core/engine/host/specs/left/left.test.ts':
                "import { mkdtempSync } from 'node:fs';\nexport const left = mkdtempSync('/tmp/left-');\n",
        },
        says: [
            'packages/core/engine/host/specs/left/left.test.ts: line 2 makes a folder outside the one of its run: join it to tmpdir()',
        ],
    },
];
