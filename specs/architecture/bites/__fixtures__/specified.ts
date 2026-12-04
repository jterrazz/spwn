import type { Fixture } from '../../__setup__/bites.ts';

const goneFile = 'core/machine/machine/contract/gone.ts';

const gone =
    "import { refused } from '../../../kernel/failure/failure.ts';\nimport { Mode } from '../../../kernel/failure/mode.ts';\n\nexport const gone = new Mode({ code: 'machine.gone', repair: 'b', type: refused, when: 'a' });\n\nexport const show = { errors: [gone], name: 'machines.show' };\n";

const unended = `${goneFile}:6: declares \`machine.gone\` and no spec ends in it: a proof raises the code, and says its sentence`;

// value: the oracle's fixtures of E-03 (`e03_outcomes_test.go`), under their names, a Go `call.Declaration` one object
// of TypeScript that lists its `errors`; then the port's own, a code said in a test's title, which the oracle's tests,
// named by an identifier, never had.
export const fixturesE03: readonly Fixture[] = [
    {
        rule: 'E-03',
        breaks: 'a call that declares a failure no spec ends in',
        patch: { [goneFile]: gone },
        says: [unended],
    },
    {
        rule: 'E-03',
        breaks: 'a code a spec only says in a comment and a constant',
        patch: {
            [goneFile]: gone,
            'core/machine/machine/specs/note.test.ts':
                "// machine.gone is raised by the call.\nexport const note = 'machine.gone';\n",
        },
        says: [unended],
    },
    {
        rule: 'E-03',
        breaks: "a code a spec only says in a test's title",
        patch: {
            [goneFile]: gone,
            'core/machine/machine/specs/titled.test.ts':
                "const which = 'one';\n\ndescribe('machine.gone', () => {\n    test.each([1])('machine.gone %d', () => {\n        expect(1).toBe(1);\n    });\n    it(`machine.gone ${which}`, () => {\n        expect(which).toBe('one');\n    });\n    test.skip('refused machine.gone', () => {\n        expect(2).toBe(2);\n    });\n});\n",
        },
        says: [unended],
    },
];

// value: a failure an extension declares by the API's `Mode`, which no proof ends in and E-03 leaves to its stories, as
// the oracle read the kernel's `failure.Mode` alone; and a failure of the kernel's a proof compares in parentheses.
export const specifiedApart: Readonly<Record<string, string>> = {
    'extensions/storage/contract/gone.ts':
        "import { Mode, refused } from '@spwn/core/extension';\n\nexport const gone = new Mode({ code: 'storage.gone', repair: 'b', type: refused, when: 'a' });\n\nexport const show = { errors: [gone], name: 'storage.show' };\n",
    [goneFile]: gone,
    'core/machine/machine/specs/gone.test.ts':
        "test('a gone machine', () => {\n    const said = 'x';\n    const ended = said === ('machine.gone');\n    expect(ended).toBe(false);\n});\n",
};

// value: a failure a proof ends in by its code written in an assertion, one a proof names by its `.code`, and one
// written among the cases a `test.each` runs, which E-03 leaves be.
export const specifiedKept: Readonly<Record<string, string>> = {
    [goneFile]: gone.replace(
        "errors: [gone]",
        "errors: [gone, held, cased]",
    ).replace(
        '\nexport const show',
        "\nexport const held = new Mode({ code: 'machine.held', repair: 'b', type: refused, when: 'a' });\n\nexport const cased = new Mode({ code: 'machine.cased', repair: 'b', type: refused, when: 'a' });\n\nexport const show",
    ),
    'core/machine/machine/specs/gone.test.ts':
        "import { gone } from '../contract/gone.ts';\n\ntest('a gone machine', () => {\n    expect(['machine.held']).toStrictEqual(['machine.held']);\n    expect(gone.code === 'x').toBe(false);\n});\n\ntest.each(['machine.cased'])('a case', (code) => {\n    expect(code).toBe(code);\n});\n",
};
