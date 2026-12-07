import type { Fixture } from '../../__setup__/bites.ts';

const described = 'core/machine/machine/contract/document.ts';
const kept = 'core/machine/machine/internal/application/kept.ts';

const schema = "import { Document } from '../../../kernel/schema/schema.ts';\n";
const memoryRecord = `${schema}export const kept = new Document<object>({ kind: 'kept' });\n`;
const memoryStore =
    "import { declare, kept as keeping } from '../../../../kernel/record/record.ts';\nimport { kept } from '../../contract/document.ts';\nexport const store = declare('machine.kept', keeping, kept);\n";
const memoryMade = `${schema}export function kept(says: string): Document<object> {\n    return new Document<object>({ kind: says });\n}\n`;
const memoryMadeStore =
    "import * as record from '../../../../kernel/record/record.ts';\nimport { kept } from '../../contract/document.ts';\nexport const store = record.declare('machine.kept', record.refillable, kept('The notes kept.'));\n";

const unheld = `${described}: describes a document \`documents\` does not list: its properties are on no page of what is supported, and none is proved or pending`;

// value: the oracle's fixtures of S-13 (`s13_held_documents_test.go`), under their names.
export const fixturesS13: readonly Fixture[] = [
    {
        rule: 'S-13',
        breaks: 'a document described and held by no gate',
        patch: { [described]: `${schema}export const document = new Document<object>({ kind: 'machinefile' });\n` },
        says: [unheld],
    },
    {
        rule: 'S-13',
        breaks: 'a document described under another name of the schema',
        patch: {
            [described]:
                "import * as named from '../../../kernel/schema/schema.ts';\ntype File = named.Document<object>;\nexport const document: File = load();\n",
        },
        says: [unheld],
    },
    {
        rule: 'S-13',
        breaks: 'a document a person writes, described beside a record of the memory',
        patch: {
            [described]: `${memoryRecord}export const document = new Document<object>({ kind: 'machinefile' });\n`,
            [kept]: memoryStore,
        },
        says: [unheld],
    },
    {
        rule: 'S-13',
        breaks: 'a document made by a function beside the one a store of the memory is declared with',
        patch: {
            [described]: `${memoryMade}export function written(): Document<object> {\n    return new Document<object>({ kind: 'machinefile' });\n}\n`,
            [kept]: memoryMadeStore,
        },
        says: [unheld],
    },
    {
        rule: 'S-13',
        breaks: 'a record of the memory declared by a proof alone',
        patch: {
            [described]: memoryRecord,
            'core/machine/machine/specs/kept/kept.test.ts':
                "import { declare, kept as keeping } from '../../../../kernel/record/record.ts';\nimport { kept } from '../../contract/document.ts';\nexport const store = declare('machine.kept', keeping, kept);\n",
        },
        says: [unheld],
    },
];

// value: what the rule of the held documents leaves alone: a record of the memory, described in a contract and
// declared by a store of the product, one declared with the creation its keys are about (plan amendment 206), and one
// made by a function a store calls, under the record brick's namespace.
export const heldKept: Readonly<Record<string, string>> = {
    [described]: memoryRecord,
    [kept]: memoryStore,
    'core/machine/plugin/contract/seen.ts': memoryRecord,
    'core/machine/plugin/internal/application/seen.ts':
        "import { declare, kept as keeping } from '../../../../kernel/record/record.ts';\nimport { kept } from '../../contract/seen.ts';\nexport const store = declare('plugins.seen', keeping, kept, (key) => key);\n",
    'core/machine/setting/contract/notes.ts': memoryMade,
    'core/machine/setting/internal/application/notes.ts': memoryMadeStore.replace('document.ts', 'notes.ts'),
};
