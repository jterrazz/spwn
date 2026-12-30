import type { Fixture } from '../../__setup__/bites.ts';

const goneFile = 'packages/core/machine/machine/contract/gone.ts';

const imported =
    "import { refused } from '../../../kernel/failure/failure.ts';\nimport { Mode } from '../../../kernel/failure/mode.ts';\n";

const gone = `${imported}export const gone = new Mode({\n    code: 'machines.gone',\n    repair: 'list them',\n    type: refused,\n    when: 'the machine is gone',\n});\n`;

const builds =
    'a failure is one literal of a contract, with its code, its type, its sentence and its repair written in it, and no function builds one';

// value: crossings of E-06.
export const fixturesE06: readonly Fixture[] = [
    {
        rule: 'E-06',
        breaks: 'a function that builds a failure',
        patch: {
            [goneFile]: `${imported}export function gone(name: string): Mode {\n    return new Mode({ code: 'machines.gone', repair: 'list them', type: refused, when: 'the machine is gone' });\n}\n`,
        },
        says: [`${goneFile}:3: answers a failure: ${builds}`],
    },
    {
        rule: 'E-06',
        breaks: 'a failure written by position',
        patch: {
            [goneFile]: `${imported}export const gone = new Mode('machines.gone', refused, 'the machine is gone', 'list them');\n`,
        },
        says: [
            `${goneFile}:3: declares a failure by position: its code, its type, its sentence and its repair are each written under their name`,
        ],
    },
    {
        rule: 'E-06',
        breaks: 'a failure whose sentence is computed',
        patch: {
            [goneFile]: gone.replace(
                "'the machine is gone'",
                "'the machine ' + name + ' is gone'",
            ),
        },
        says: [
            `${goneFile}:3: the failure machines.gone does not hold its sentence: \`when\` is one text, word for word what a person reads`,
        ],
    },
    {
        rule: 'E-06',
        breaks: 'a failure that does not say its type',
        patch: { [goneFile]: gone.replace('    type: refused,\n', '') },
        says: [
            `${goneFile}:3: the failure machines.gone does not say its type, one of the four of the kernel: the status its command exits with is computed from it`,
        ],
    },
    {
        rule: 'E-06',
        breaks: 'a failure declared twice',
        patch: {
            [goneFile]: gone,
            'packages/core/machine/setup/contract/errors.ts': gone,
        },
        says: [
            `packages/core/machine/setup/contract/errors.ts:3: declares the failure machines.gone, which ${goneFile} declares already: a sentence has one owner`,
        ],
    },
    {
        rule: 'E-06',
        breaks: 'a finding whose sentence is formed elsewhere',
        patch: {
            'packages/extensions/machines/accounts/internal/application/expired.ts':
                "function sentence(name: string): string {\n    return name;\n}\nexport const expired: Finding = { repair: 'sign in', says: sentence('gh') };\nexport const shorthand = (says: string): readonly Finding[] => [{ repair: 'sign in', says }];\n",
        },
        says: [
            'packages/extensions/machines/accounts/internal/application/expired.ts:4: forms the sentence of a finding elsewhere: `says` is written where the finding is, as a text, texts joined or one template of written words, so that it is read where it is declared',
            'packages/extensions/machines/accounts/internal/application/expired.ts:5: forms the sentence of a finding elsewhere: `says` is written where the finding is, as a text, texts joined or one template of written words, so that it is read where it is declared',
        ],
    },
    {
        rule: 'E-06',
        breaks: 'a failure whose code is not written in it',
        patch: { [goneFile]: gone.replace("code: 'machines.gone'", "code: `machines.${'gone'}`") },
        says: [
            `${goneFile}:3: declares a failure whose code is not written in it: a code is one text, \`<noun>.<what-failed>\``,
        ],
    },
    {
        rule: 'E-06',
        breaks: 'a failure whose code names no noun',
        patch: { [goneFile]: gone.replace("code: 'machines.gone'", "code: 'Gone'") },
        says: [
            `${goneFile}:3: declares a failure whose code is not written in it: a code is one text, \`<noun>.<what-failed>\``,
        ],
    },
    {
        rule: 'E-06',
        breaks: 'a failure made from a value elsewhere',
        patch: {
            [goneFile]: `${imported}const spec = { code: 'Bad', repair: '', type: refused, when: 'the machine is gone' };\nexport const gone = new Mode(spec);\n`,
        },
        says: [`${goneFile}:4: declares a failure from a value made elsewhere: ${builds}`],
    },
    {
        rule: 'E-06',
        breaks: 'a failure built in a function that does not say it answers one',
        patch: {
            [goneFile]: `${imported}export const gone = (name: string) =>\n    new Mode({ code: 'machines.gone', repair: 'list them', type: refused, when: 'the machine is gone' });\n`,
        },
        says: [`${goneFile}:4: builds a failure in a function: ${builds}`],
    },
    {
        rule: 'E-06',
        breaks: 'a failure whose repair is computed',
        patch: { [goneFile]: gone.replace("'list them'", "'list ' + name") },
        says: [
            `${goneFile}:3: the failure machines.gone does not hold its repair: \`repair\` is one text, what a person does next`,
        ],
    },
    {
        rule: 'E-06',
        breaks: 'a failure of no type declared again',
        patch: {
            [goneFile]: gone,
            'packages/core/machine/setup/contract/errors.ts': gone.replace('type: refused', "type: 'lost'"),
        },
        says: [
            'packages/core/machine/setup/contract/errors.ts:3: the failure machines.gone does not say its type, one of the four of the kernel: the status its command exits with is computed from it',
            `packages/core/machine/setup/contract/errors.ts:3: declares the failure machines.gone, which ${goneFile} declares already: a sentence has one owner`,
        ],
    },
    {
        rule: 'E-06',
        breaks: 'a finding whose sentence is only its gaps',
        patch: {
            'packages/extensions/machines/accounts/internal/application/expired.ts':
                "function sentence(name: string): string {\n    return name;\n}\nexport const expired: Finding = { repair: 'sign in', says: `${sentence('gh')}` };\n",
        },
        says: [
            'packages/extensions/machines/accounts/internal/application/expired.ts:4: forms the sentence of a finding elsewhere: `says` is written where the finding is, as a text, texts joined or one template of written words, so that it is read where it is declared',
        ],
    },
];

// value: a failure as the kernel declares one, under a type imported by another name, the specimen's copy of it, the
// kernel's carrier copying a failure that crossed, findings whose sentence is a text, a template of written words,
// texts joined or relayed from a declaration, and an object that says what it is handed under no type naming `Finding`,
// which E-06 leaves be.
export const readableKept: Readonly<Record<string, string>> = {
    [goneFile]: gone.replaceAll('refused', 'refusedType').replace(
        '{ refusedType }',
        '{ refused as refusedType }',
    ),
    'packages/extensions/machines/example/contract/gone.ts': gone.replaceAll('../../../kernel', '../../../../core/kernel'),
    'packages/core/kernel/command/carried.ts':
        "import { Mode } from '../failure/mode.ts';\nexport function failureOf(carried: Mode): object {\n    return new Mode(carried);\n}\n",
    'packages/extensions/machines/accounts/internal/application/expired.ts':
        "export function expired(label: string, declared: { readonly says: string }): readonly Finding[] {\n    return [\n        { repair: 'sign in', says: 'the sign-in has expired' },\n        { repair: 'sign in', says: `the sign-in to ${label} has expired` },\n        { repair: 'sign in', says: 'the sign-in to ' + 'gh' },\n        { repair: 'sign in', says: declared.says },\n    ];\n}\nexport function drafted(says: string, repair: string): Need {\n    return { repair, says };\n}\n",
};
