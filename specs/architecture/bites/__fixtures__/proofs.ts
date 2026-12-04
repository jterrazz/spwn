import type { Fixture } from '../../__setup__/bites.ts';

const domain = 'primitives/board/internal/domain/__tests__';
const kit = 'primitives/board/specs/fake';

const home = (file: string, line: number, said: string): string =>
    `${file}: line ${String(line)} reads the home, ${said}, in a proof: a proof runs in a folder made for it and is handed that home`;
const skipped = (file: string, line: number, said: string): string =>
    `${file}: line ${String(line)} skips a test, ${said}: a test that does not run proves nothing; it runs, or it is deleted`;
const ordered = (file: string, line: number, said: string): string =>
    `${file}: line ${String(line)} ${said}: a test that leaves a state behind orders the tests; the state is built in the test`;
const tolerant = (file: string, line: number, said: string): string =>
    `${file}: line ${String(line)} ${said}: a proof states the exact answer once`;

// value: the oracle's fixtures of T-01 (`t01_home_test.go`) the port refuses, under their names, and the forms the
// port reads the home by; the two that name a folder written as data are kept (PLAN-TS amendment 119 (c)).
export const fixturesT01: readonly Fixture[] = [
    {
        rule: 'T-01',
        breaks: 'a proof that asks for the home of the person',
        patch: { [`${domain}/home.test.ts`]: "import { homedir } from 'node:os';\nexport const home = homedir();\n" },
        says: [home(`${domain}/home.test.ts`, 2, 'homedir()')],
    },
    {
        rule: 'T-01',
        breaks: 'a proof that reads the variable of the home',
        patch: { [`${domain}/env.test.ts`]: 'export const home = process.env.HOME;\n' },
        says: [home(`${domain}/env.test.ts`, 1, 'process.env.HOME')],
    },
    {
        rule: 'T-01',
        breaks: 'a kit that asks the system of the module of os for the home',
        patch: { [`${kit}/home.ts`]: "import * as os from 'node:os';\nexport const dir = os.homedir();\n" },
        says: [home(`${kit}/home.ts`, 2, 'os.homedir()')],
    },
    {
        rule: 'T-01',
        breaks: 'a proof that asks the system for the home of its user',
        patch: { [`${domain}/user.test.ts`]: "import { userInfo } from 'node:os';\nexport const home = userInfo().homedir;\n" },
        says: [home(`${domain}/user.test.ts`, 2, 'userInfo().homedir')],
    },
    {
        rule: 'T-01',
        breaks: "a proof that reads the variable of the home by a key of Bun's environment",
        patch: { [`${domain}/keyed.test.ts`]: "export const home = Bun.env['HOME'];\n" },
        says: [home(`${domain}/keyed.test.ts`, 1, "Bun.env['HOME']")],
    },
    {
        rule: 'T-01',
        breaks: 'a listed proof that no longer reads the home',
        patch: { 'app/engine/specs/whole/__setup__/apart.ts': 'export const roots: readonly string[] = [];\n' },
        says: [
            'app/engine/specs/whole/__setup__/apart.ts: listed as a proof that reads the real home, and reads none: its line leaves the list',
        ],
    },
];

// value: the oracle's fixtures of T-05 (`t05_skipped_test.go`), under their names, the build constraint read as the
// test a condition runs; and a suite skipped by a choice no marked guest makes.
export const fixturesT05: readonly Fixture[] = [
    {
        rule: 'T-05',
        breaks: 'a test that skips itself',
        patch: { [`${domain}/skip.test.ts`]: "test.skip('later', () => {\n    expect(1).toBe(1);\n});\n" },
        says: [skipped(`${domain}/skip.test.ts`, 1, 'test.skip')],
    },
    {
        rule: 'T-05',
        breaks: 'a test a build constraint hides',
        patch: {
            [`${domain}/tagged.test.ts`]:
                "test.skipIf(process.platform === 'win32')('tagged', () => {\n    expect(1).toBe(1);\n});\n",
        },
        says: [skipped(`${domain}/tagged.test.ts`, 1, 'test.skipIf')],
    },
    {
        rule: 'T-05',
        breaks: 'a test a condition runs',
        patch: { [`${domain}/when.test.ts`]: "it.if(false)('when', () => {\n    expect(1).toBe(1);\n});\n" },
        says: [skipped(`${domain}/when.test.ts`, 1, 'it.if')],
    },
    {
        rule: 'T-05',
        breaks: 'a suite skipped by a choice no marked guest makes',
        patch: {
            [`${domain}/chosen.test.ts`]:
                "const onLinux = process.platform === 'linux' ? describe : describe.skip;\nonLinux('chosen', () => {\n    test('one', () => {\n        expect(1).toBe(1);\n    });\n});\n",
        },
        says: [skipped(`${domain}/chosen.test.ts`, 1, 'describe.skip')],
    },
    {
        rule: 'T-05',
        breaks: 'a test left to do',
        patch: { [`${domain}/todo.test.ts`]: "test.todo('later');\n" },
        says: [skipped(`${domain}/todo.test.ts`, 1, 'test.todo')],
    },
];

// value: the oracle's fixtures of T-06 (`t06_ordered_test.go`), under their names, `TestMain` read as a hook that
// runs before the tests.
export const fixturesT06: readonly Fixture[] = [
    {
        rule: 'T-06',
        breaks: 'a test that writes a variable of its package',
        patch: {
            [`${domain}/shared.test.ts`]:
                "let count = 0;\ntest('first', () => {\n    count += 1;\n    expect(count).toBe(1);\n});\n",
        },
        says: [ordered(`${domain}/shared.test.ts`, 3, 'writes `count`, a variable of the module, in a test')],
    },
    {
        rule: 'T-06',
        breaks: 'a TestMain that prepares a state',
        patch: {
            [`${domain}/main.test.ts`]:
                "beforeAll(() => {\n    prepare();\n});\ntest('one', () => {\n    expect(1).toBe(1);\n});\n",
        },
        says: [ordered(`${domain}/main.test.ts`, 1, 'prepares a state with beforeAll before the tests')],
    },
    {
        rule: 'T-06',
        breaks: 'a test that writes a field of an object of its module',
        patch: {
            [`${domain}/field.test.ts`]:
                "const state = { seen: 0 };\ntest('first', () => {\n    state.seen++;\n    expect(state.seen).toBe(1);\n});\n",
        },
        says: [ordered(`${domain}/field.test.ts`, 3, 'writes `state`, a variable of the module, in a test')],
    },
];

// value: the oracle's fixtures of T-04 (`t04_tolerance_test.go`), under their names, each in the words of bun test.
export const fixturesT04: readonly Fixture[] = [
    {
        rule: 'T-04',
        breaks: 'a proof that waits for a state to come',
        patch: { [`${domain}/eventually.test.ts`]: "test('later', async () => {\n    await waitFor(ready);\n});\n" },
        says: [
            tolerant(`${domain}/eventually.test.ts`, 2, 'calls waitFor in a proof: a proof does not wait for a state to come; the state is handed, or the event is'),
        ],
    },
    {
        rule: 'T-04',
        breaks: 'a proof that loops around an assertion',
        patch: {
            [`${domain}/retry.test.ts`]:
                "test('again', () => {\n    for (let i = 0; i < 3; i += 1) {\n        expect(ready()).toBe(true);\n    }\n});\n",
        },
        says: [
            tolerant(`${domain}/retry.test.ts`, 2, 'loops around an assertion in a proof: a retry hides a failure; a table is a loop over its cases, and the answer is read once'),
        ],
    },
    {
        rule: 'T-04',
        breaks: 'a proof that reads a stream for a word',
        patch: { [`${domain}/said.test.ts`]: "test('says', () => {\n    expect(stdout).toContain('hello');\n});\n" },
        says: [
            tolerant(`${domain}/said.test.ts`, 2, 'reads `stdout` for a part of it in a proof: a stream is a golden, held whole and exact'),
        ],
    },
    {
        rule: 'T-04',
        breaks: 'a proof that tolerates a difference',
        patch: { [`${domain}/delta.test.ts`]: "test('near', () => {\n    expect(got).toBeCloseTo(1, 1);\n});\n" },
        says: [
            tolerant(`${domain}/delta.test.ts`, 2, 'calls toBeCloseTo in a proof: a tolerance is an answer that was not stated; state the exact one'),
        ],
    },
    {
        rule: 'T-04',
        breaks: 'a proof that retries a count of times',
        patch: {
            [`${domain}/count.test.ts`]:
                "test('count', () => {\n    let left = 3;\n    while (left > 0) {\n        left -= 1;\n        expect(ready()).toBe(true);\n    }\n});\n",
        },
        says: [
            tolerant(`${domain}/count.test.ts`, 3, 'loops around an assertion in a proof: a retry hides a failure; a table is a loop over its cases, and the answer is read once'),
        ],
    },
];

const window = 'app/desktop/src/__tests__';

// value: the forms the T5-RULES-2G read found the rules of the proofs let pass: the window's proofs left out, a skip
// chosen by a binding named for the guest that asks no marker, the home taken out of an environment by its name or
// asked of the module of os by a written key, and a state prepared or written under a name the test does not own.
export const fixturesProofsReached: readonly Fixture[] = [
    {
        rule: 'T-05',
        breaks: "a test of the window that a condition skips",
        patch: { [`${window}/window.test.ts`]: "test.skipIf(true)('drawn', () => {\n    expect(1).toBe(1);\n});\n" },
        says: [skipped(`${window}/window.test.ts`, 1, 'test.skipIf')],
    },
    {
        rule: 'T-05',
        breaks: 'a suite skipped by a choice named for the guest that asks no marker',
        patch: {
            [`${kit}/guest.ts`]:
                "import { existsSync } from 'node:fs';\nexport const onGuest = existsSync('/var/tmp/spwn-proof-guest') ? describe : describe.skip;\n",
        },
        says: [skipped(`${kit}/guest.ts`, 2, 'describe.skip')],
    },
    {
        rule: 'T-05',
        breaks: 'a suite skipped beside an onGuest of its own file',
        patch: {
            [`${domain}/own.test.ts`]:
                "const onGuest = describe;\nconst onLinux = process.platform === 'linux' ? onGuest : describe.skip;\nonLinux('own', () => {\n    test('one', () => {\n        expect(1).toBe(1);\n    });\n});\n",
        },
        says: [skipped(`${domain}/own.test.ts`, 2, 'describe.skip')],
    },
    {
        rule: 'T-01',
        breaks: 'a proof that takes the home out of the environment by its name',
        patch: { [`${domain}/taken.test.ts`]: 'const { HOME: mine } = process.env;\nexport const home = mine;\n' },
        says: [home(`${domain}/taken.test.ts`, 1, '{ HOME: mine } = process.env')],
    },
    {
        rule: 'T-01',
        breaks: 'a proof that asks the module of os for the home by a written key',
        patch: { [`${domain}/keyed-os.test.ts`]: "import * as os from 'node:os';\nexport const dir = os['homedir']();\n" },
        says: [home(`${domain}/keyed-os.test.ts`, 2, "os['homedir']()")],
    },
    {
        rule: 'T-06',
        breaks: 'a hook before the tests imported under another name',
        patch: {
            [`${domain}/renamed.test.ts`]:
                "import { beforeAll as prepared } from 'vitest';\nprepared(() => {\n    prepare();\n});\ntest('one', () => {\n    expect(1).toBe(1);\n});\n",
        },
        says: [ordered(`${domain}/renamed.test.ts`, 2, 'prepares a state with prepared before the tests')],
    },
    {
        rule: 'T-06',
        breaks: 'a test that writes a variable of its suite',
        patch: {
            [`${domain}/suite.test.ts`]:
                "describe('suite', () => {\n    let count = 0;\n    test('first', () => {\n        count += 1;\n        expect(count).toBe(1);\n    });\n});\n",
        },
        says: [ordered(`${domain}/suite.test.ts`, 4, 'writes `count`, a variable of the module, in a test')],
    },
    {
        rule: 'T-06',
        breaks: 'a test that writes a field of an object it imports',
        patch: {
            [`${domain}/imported.test.ts`]:
                "import { state } from './state.ts';\ntest('first', () => {\n    state.seen = 1;\n    expect(state.seen).toBe(1);\n});\n",
        },
        says: [ordered(`${domain}/imported.test.ts`, 3, 'writes `state`, a variable of the module, in a test')],
    },
    {
        rule: 'T-04',
        breaks: "a locator awaited outside the window's proofs in a browser",
        patch: { [`${domain}/located.test.ts`]: "test('drawn', async () => {\n    await page.locator('.nav').waitFor();\n});\n" },
        says: [
            tolerant(`${domain}/located.test.ts`, 2, 'calls waitFor in a proof: a proof does not wait for a state to come; the state is handed, or the event is'),
        ],
    },
];

const marked =
    "import { guest, guestMarker } from '@spwn/test/bin';\nexport const onGuest = guest(guestMarker) ? describe : describe.skip;\n";
const suite = "('one', () => {\n    test('one', () => {\n        expect(1).toBe(1);\n    });\n});\n";

// value: the forms the T5-RULES-2H read found the rules of the proofs let pass: a skip beside an imported onGuest
// chosen by no platform, an onGuest imported from a file that binds it to no guest, a skip by its written key, a
// stream read as a member for a part of it, and a browser's wait on a locator the page does not hand.
export const fixturesProofsProbed: readonly Fixture[] = [
    {
        rule: 'T-05',
        breaks: 'a suite skipped off CI beside the onGuest of the guest marker',
        patch: {
            [`${kit}/guest.ts`]: marked,
            [`${domain}/ci.test.ts`]: `import { onGuest } from '../../../specs/fake/guest.ts';\nconst onCi = process.env['CI'] === undefined ? onGuest : describe.skip;\nonCi${suite}`,
        },
        says: [skipped(`${domain}/ci.test.ts`, 2, 'describe.skip')],
    },
    {
        rule: 'T-05',
        breaks: 'a suite skipped beside an onGuest imported from a file that binds it to no guest',
        patch: {
            [`${kit}/bound.ts`]: 'export const onGuest = describe;\n',
            [`${domain}/bound.test.ts`]: `import { onGuest } from '../../../specs/fake/bound.ts';\nconst onAMac = process.platform === 'darwin' ? onGuest : describe.skip;\nonAMac${suite}`,
        },
        says: [skipped(`${domain}/bound.test.ts`, 2, 'describe.skip')],
    },
    {
        rule: 'T-05',
        breaks: 'a suite skipped by its written key',
        patch: { [`${domain}/keyed.test.ts`]: `describe['skip']${suite}` },
        says: [skipped(`${domain}/keyed.test.ts`, 1, "describe['skip']")],
    },
    {
        rule: 'T-04',
        breaks: 'a proof that reads a stream of a run, a member, for a word',
        patch: { [`${domain}/member.test.ts`]: "test('member', () => {\n    expect(result.stdout).toContain('hello');\n});\n" },
        says: [
            tolerant(`${domain}/member.test.ts`, 2, 'reads `stdout` for a part of it in a proof: a stream is a golden, held whole and exact'),
        ],
    },
    {
        rule: 'T-04',
        breaks: "a wait on a locator of its own in the window's proofs in a browser",
        patch: {
            'app/desktop/specs/website/measure/__setup__/homemade.ts':
                "const locator = () => ({ waitFor: async () => undefined });\nexport async function drawn(): Promise<void> {\n    await locator().waitFor();\n}\n",
        },
        says: [
            tolerant('app/desktop/specs/website/measure/__setup__/homemade.ts', 3, 'calls waitFor in a proof: a proof does not wait for a state to come; the state is handed, or the event is'),
        ],
    },
];

// value: what the rules of the proofs leave alone: a path written as the data of a fake system (the oracle's two
// fixtures of T-01 that name one, PLAN-TS amendment 119 (c)), a suite the guest marker chooses to run, a table looped
// over its cases, a stream held whole, a variable a test declares, a hook that cleans after each test, and a browser's
// wait for an element of the page it draws.
export const proofsKept: Readonly<Record<string, string>> = {
    [`${domain}/keys.test.ts`]: "export const keys = '/Users/someone/.ssh';\n",
    [`${kit}/tilde.ts`]: "export const dir = '~/work';\n",
    [`${kit}/guest.ts`]: marked,
    [`${domain}/linux.test.ts`]: `import { onGuest } from '../../../specs/fake/guest.ts';\nconst mac = process.platform === 'darwin';\nconst onLinux = mac ? describe.skip : onGuest;\nonLinux${suite}`,
    [`${domain}/mac.test.ts`]:
        "import { onGuest } from '../../../specs/fake/guest.ts';\nconst onAMac = process.platform === 'darwin' ? onGuest : describe.skip;\nonAMac('mac', () => {\n    test('one', () => {\n        expect(1).toBe(1);\n    });\n});\n",
    [`${domain}/table.test.ts`]:
        "const cases = [1, 2];\ntest('each', () => {\n    for (const each of cases) {\n        expect(each).toBe(each);\n    }\n    let mine = 0;\n    mine += 1;\n    expect(mine).toBe(1);\n    expect(stdout).toBe('hello\\n');\n});\nafterEach(() => {\n    expect(1).toBe(1);\n});\n",
    'app/desktop/specs/website/measure/__setup__/drawn.ts':
        "import type { Page } from 'playwright';\nexport async function drawn(page: Page): Promise<void> {\n    await page.locator('.nav').first().waitFor();\n}\n",
    'app/desktop/specs/website/measure/__setup__/opened.ts':
        "import type { Browser, Page } from 'playwright';\nasync function paged(browser: Browser): Promise<Page> {\n    return await browser.newPage();\n}\nexport async function opened(browser: Browser): Promise<void> {\n    const page = await paged(browser);\n    await page.locator('.nav').waitFor();\n}\n",
};

// value: the forms the T5-RULES-2I read found the rules of the proofs let pass: a skip by a constant key, taken out of
// the tester by its name, or of a tester imported under another name, a test run on a condition, a stream read by its
// written key, and a browser's wait on a `page` of the file's own making.
export const fixturesProofsRead: readonly Fixture[] = [
    {
        rule: 'T-05',
        breaks: 'a suite skipped by a constant key',
        patch: { [`${domain}/constant.test.ts`]: `const k = 'skip';\ndescribe[k]${suite}` },
        says: [skipped(`${domain}/constant.test.ts`, 2, 'describe[k]')],
    },
    {
        rule: 'T-05',
        breaks: 'a skip taken out of the suite by its name',
        patch: { [`${domain}/taken.test.ts`]: `const { skip } = describe;\nskip${suite}` },
        says: [skipped(`${domain}/taken.test.ts`, 1, 'skip')],
    },
    {
        rule: 'T-05',
        breaks: 'a suite imported under another name and skipped',
        patch: { [`${domain}/renamed.test.ts`]: `import { describe as suite } from 'vitest';\nsuite.skip${suite}` },
        says: [skipped(`${domain}/renamed.test.ts`, 2, 'suite.skip')],
    },
    {
        rule: 'T-05',
        breaks: 'a test a condition runs, written runIf',
        patch: { [`${domain}/runif.test.ts`]: "test.runIf(false)('when', () => {\n    expect(1).toBe(1);\n});\n" },
        says: [skipped(`${domain}/runif.test.ts`, 1, 'test.runIf')],
    },
    {
        rule: 'T-04',
        breaks: 'a proof that reads a stream of a run by its written key, for a word',
        patch: { [`${domain}/keyed.test.ts`]: "test('keyed', () => {\n    expect(run['stderr']).toContain('hello');\n});\n" },
        says: [
            tolerant(`${domain}/keyed.test.ts`, 2, 'reads `stderr` for a part of it in a proof: a stream is a golden, held whole and exact'),
        ],
    },
    {
        rule: 'T-04',
        breaks: "a wait on a page of the file's own making in the window's proofs in a browser",
        patch: {
            'app/desktop/specs/website/measure/__setup__/own-page.ts':
                "const page = { locator: () => ({ waitFor: async () => undefined }) };\nexport async function drawn(): Promise<void> {\n    await page.locator().waitFor();\n}\n",
        },
        says: [
            tolerant('app/desktop/specs/website/measure/__setup__/own-page.ts', 3, 'calls waitFor in a proof: a proof does not wait for a state to come; the state is handed, or the event is'),
        ],
    },
];
