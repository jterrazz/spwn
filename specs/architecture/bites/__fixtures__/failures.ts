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

const ownersFile = 'core/kernel/failure/owners.ts';

function owners(folder: string): string {
    return `export const owners: Readonly<Record<string, string>> = {\n    keychain: '${folder}',\n};\n`;
}

const locked = mode('locked', "code: 'keychain.locked', when: 'it is locked', repair: 'unlock it'");

// value: the port's own fixtures of E-01 and E-02 (PLAN-TS amendment 119 (b)): the kernel's owner list gives a noun
// to one folder alone, and a code is said outside its declaration in a list that is no call's `refuses`.
export const fixturesOwners: readonly Fixture[] = [
    {
        rule: 'E-01',
        breaks: "a code of a noun the kernel's owner list gives another folder",
        patch: {
            [ownersFile]: owners('core/engine/vault'),
            [`${contract}/locked.ts`]: `${imported}${locked}`,
        },
        says: [`${contract}/locked.ts:2: the code \`keychain.locked\` does not open with \`machine.\`: ${notOwn}`],
    },
    {
        rule: 'E-01',
        breaks: "a kernel's owner list that gives a noun the wire never carried",
        patch: {
            [ownersFile]: `export const owners: Readonly<Record<string, string>> = {\n    keychain: '${contract}',\n    settings: '${contract}',\n};\n`,
        },
        says: [
            `${ownersFile}:3: the owner list gives the noun \`settings.\` to ${contract}: it holds the wire's \`engine.\` and \`keychain.\` alone`,
        ],
    },
    {
        rule: 'E-02',
        breaks: "a code in a refuses that is no call's command",
        patch: {
            [`${contract}/spelled.ts`]: `${imported}${mode('one', "code: 'machine.one', when: 'a', repair: 'b'")}export const hidden = { refuses: ['machine.one'] };\n`,
        },
        says: [
            `${contract}/spelled.ts:3: spells the code \`machine.one\` outside its declaration: the mode is named, never its code`,
        ],
    },
    {
        rule: 'E-02',
        breaks: "a code in a refuses nested under a call's command",
        patch: {
            [`${contract}/spelled.ts`]: `${imported}${mode('one', "code: 'machine.one', when: 'a', repair: 'b'")}export const call = { command: { other: { refuses: ['machine.one'] } } };\n`,
        },
        says: [
            `${contract}/spelled.ts:3: spells the code \`machine.one\` outside its declaration: the mode is named, never its code`,
        ],
    },
    {
        rule: 'E-02',
        breaks: 'a code in a refuses under a command no call is given',
        patch: {
            [`${contract}/spelled.ts`]: `${imported}${mode('one', "code: 'machine.one', when: 'a', repair: 'b'")}export const hidden = { command: { refuses: ['machine.one'] } };\n`,
        },
        says: [
            `${contract}/spelled.ts:3: spells the code \`machine.one\` outside its declaration: the mode is named, never its code`,
        ],
    },
    {
        rule: 'E-02',
        breaks: 'a code in a refuses of a command named beside no call',
        patch: {
            [`${contract}/spelled.ts`]: `${imported}${mode('one', "code: 'machine.one', when: 'a', repair: 'b'")}const showing = { refuses: ['machine.one'] };\nexport const hidden = { command: showing };\n`,
        },
        says: [
            `${contract}/spelled.ts:3: spells the code \`machine.one\` outside its declaration: the mode is named, never its code`,
        ],
    },
    {
        rule: 'E-02',
        breaks: "a code in a refuses handed to a maker of the file's own, not the API's",
        patch: {
            [`${contract}/spelled.ts`]: `${imported}${mode('one', "code: 'machine.one', when: 'a', repair: 'b'")}export const call = defineCall({ command: { refuses: ['machine.one'] } });\nfunction defineCall(made: unknown): unknown {\n    return made;\n}\n`,
        },
        says: [
            `${contract}/spelled.ts:3: spells the code \`machine.one\` outside its declaration: the mode is named, never its code`,
        ],
    },
    {
        rule: 'E-02',
        breaks: "a code in a refuses handed to a defineCall imported from a file that is not the API's",
        patch: {
            [`${contract}/spelled.ts`]: `${imported}${mode('one', "code: 'machine.one', when: 'a', repair: 'b'")}export const call = defineCall({ command: { refuses: ['machine.one'] } });\nimport { defineCall } from './calls.ts';\n`,
        },
        says: [
            `${contract}/spelled.ts:3: spells the code \`machine.one\` outside its declaration: the mode is named, never its code`,
        ],
    },
    {
        rule: 'E-02',
        breaks: "a code spelled in a list that is no call's refuses",
        patch: {
            [`${contract}/spelled.ts`]: `${imported}${mode('one', "code: 'machine.one', when: 'a', repair: 'b'")}export const call = { refused: ['machine.one'] };\n`,
        },
        says: [
            `${contract}/spelled.ts:3: spells the code \`machine.one\` outside its declaration: the mode is named, never its code`,
        ],
    },
    {
        rule: 'E-02',
        breaks: "a code handed to a function under a call's refuses",
        patch: {
            [`${contract}/spelled.ts`]: `${imported}${mode('one', "code: 'machine.one', when: 'a', repair: 'b'")}export const call = { refuses: String('machine.one') };\n`,
        },
        says: [
            `${contract}/spelled.ts:3: spells the code \`machine.one\` outside its declaration: the mode is named, never its code`,
        ],
    },
];

// value: a code of a noun the kernel's owner list gives the folder that declares it, and the codes the `refuses` of a
// call's command names, written in the call the API's `defineCall` makes or in a command named beside it and handed
// to one, the maker imported from the API's face or from its file of the makers, which E-01 and E-02 keep.
export const ownersKept = {
    [ownersFile]: owners(contract),
    [`${contract}/locked.ts`]: `${imported}${locked}`,
    [`${contract}/refusing.ts`]: `${imported}${mode('one', "code: 'machine.one', when: 'a', repair: 'b'")}import { defineCall as call } from '@spwn/core/extension';\nconst removal = { on: 'machine', refuses: ['machine.one'] } as const;\nexport const calls = [call({ command: { refuses: ['machine.one'] as const } }), call({ command: removal })];\n`,
    [`${contract}/refused.ts`]: `import { defineCall } from '../../../extension/bind.ts';\nexport const removal = defineCall({ command: ({ refuses: ['machine.one'] } satisfies object) });\n`,
};
