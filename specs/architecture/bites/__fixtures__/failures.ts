import type { Fixture } from '../../__setup__/bites.ts';

const contract = 'core/machine/machine/contract';

const imported = "import { Mode } from '../../../kernel/failure/mode.ts';\n";

function mode(name: string, fields: string): string {
    return `export const ${name} = new Mode({ ${fields}, type: 'failed' });\n`;
}

const notOwn = "a failure is the unit's own, and its code says whose";

// value: the oracle's fixtures of E-01 (`e01_failures_test.go`), under their names, a mode of Go one of TypeScript.
export const fixturesE01: readonly Fixture[] = [
    {
        rule: 'E-01',
        breaks: 'a code that opens with another unit',
        patch: {
            [`${contract}/foreign.ts`]: `${imported}${mode('foreign', "code: 'engine.gone', when: 'it is gone', repair: 'bring it back'")}`,
        },
        says: [`${contract}/foreign.ts:2: the code \`engine.gone\` does not open with \`machine.\`: ${notOwn}`],
    },
    {
        rule: 'E-01',
        breaks: "a code that opens with the noun of another unit's calls",
        patch: {
            [`${contract}/foreign.ts`]: `${imported}${mode('foreign', "code: 'settings.gone', when: 'it is gone', repair: 'bring it back'")}`,
        },
        says: [`${contract}/foreign.ts:2: the code \`settings.gone\` does not open with \`machine.\`: ${notOwn}`],
    },
    {
        rule: 'E-01',
        breaks: 'a failure that says no repair',
        patch: {
            [`${contract}/silent.ts`]: `${imported}${mode('silent', "code: 'machine.silent', when: 'it is quiet'")}`,
        },
        says: [`${contract}/silent.ts:2: the failure \`machine.silent\` says no \`Repair\`: it tells what to do`],
    },
    {
        rule: 'E-01',
        breaks: 'a failure that says no sentence',
        patch: {
            [`${contract}/mute.ts`]: `${imported}${mode('mute', "code: 'machine.mute', repair: 'ask again'")}`,
        },
        says: [`${contract}/mute.ts:2: the failure \`machine.mute\` says no \`When\`: it is written where it is declared`],
    },
];

// value: the oracle's fixtures of E-02 (`e02_codes_test.go`), under their names.
export const fixturesE02: readonly Fixture[] = [
    {
        rule: 'E-02',
        breaks: 'two modes that share a code',
        patch: {
            [`${contract}/twice.ts`]: `${imported}${mode('one', "code: 'machine.same', when: 'a', repair: 'b'")}${mode('two', "code: 'machine.same', when: 'a', repair: 'b'")}`,
        },
        says: [
            `${contract}/twice.ts:3: the code \`machine.same\` is declared again: ${contract}/twice.ts:2 declares it first`,
        ],
    },
    {
        rule: 'E-02',
        breaks: 'a code spelled outside its declaration',
        patch: {
            [`${contract}/spelled.ts`]: `${imported}${mode('one', "code: 'machine.one', when: 'a', repair: 'b'")}export const again = 'machine.one';\n`,
        },
        says: [
            `${contract}/spelled.ts:3: spells the code \`machine.one\` outside its declaration: the mode is named, never its code`,
        ],
    },
    {
        rule: 'E-02',
        breaks: 'a code spelled in a template outside its declaration',
        patch: {
            [`${contract}/spelled.ts`]: `${imported}${mode('one', "code: 'machine.one', when: 'a', repair: 'b'")}export const again = \`machine.one\`;\n`,
        },
        says: [
            `${contract}/spelled.ts:3: spells the code \`machine.one\` outside its declaration: the mode is named, never its code`,
        ],
    },
];

// value: a code that opens with the noun of a call its brick publishes, which E-01 holds the brick's own.
export const ownNoun = {
    'core/machine/machine/brick.yaml':
        "brick: machine\npurpose: 'It is machine.'\nstatus: living\nlanguage: typescript\nneeds: [core/kernel/call]\npublishes:\n    calls: [machines.list]\n",
    [`${contract}/listed.ts`]: `${imported}${mode('listed', "code: 'machines.gone', when: 'it is gone', repair: 'list them'")}`,
};
