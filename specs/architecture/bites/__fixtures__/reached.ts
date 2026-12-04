import { sound } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

const owner = 'core/engine/engine/internal/infrastructure/process/environment.ts';
const composition = 'core/machine/machine/composition.ts';

const reads = (file: string, line: number, said: string): string =>
    `${file}: line ${String(line)} reads the environment, ${said}: only ${owner} reads it, and the home, the terminal's kind, the language and the terminal's PATH alone; a unit declares its section of the configuration and is handed its values`;

// value: the forms the T5-RULES-2F read found K-01 let pass: the global object under its other names, `import.meta`
// handed on or reached by a key no one can name, a loader reached by a written key, and the process taken out of the
// global object by its name.
export const fixturesK01Reached: readonly Fixture[] = [
    {
        rule: 'K-01',
        breaks: 'a brick that reaches the process through the global object named global',
        patch: { [composition]: 'export const tart = global.process.env.TART;\n' },
        says: [reads(composition, 1, 'global.process.env.TART')],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that reaches the process through the global object named self',
        patch: { [composition]: 'export const tart = self.process.env.TART;\n' },
        says: [reads(composition, 1, 'self.process.env.TART')],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that holds import.meta under another name',
        patch: { [composition]: 'const meta = import.meta;\nexport const tart = meta.env.TART;\n' },
        says: [reads(composition, 1, 'import.meta')],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that reaches into import.meta by a key it does not name',
        patch: { [composition]: "const named = 'env';\nexport const tart = import.meta[named].TART;\n" },
        says: [reads(composition, 2, 'import.meta[named]')],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that loads the module of the process through the require of Bun reached by its written key',
        patch: { [composition]: "export const tart = import.meta['require']('process').env.TART;\n" },
        says: [reads(composition, 1, "import.meta['require']('process')")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that loads the module of the process through the require of its module reached by its written key',
        patch: { [composition]: "export const tart = module['require']('process').env.TART;\n" },
        says: [reads(composition, 1, "module['require']('process')")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that holds the require of its module reached by its written key',
        patch: { [composition]: "const load = module['require'];\nexport const tart = load('process').env.TART;\n" },
        says: [reads(composition, 1, "module['require']")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that takes the process out of the global object by its name',
        patch: { [composition]: 'const { process: own } = globalThis;\nexport const tart = own.env.TART;\n' },
        says: [reads(composition, 1, '{ process: own } = globalThis')],
    },
];

const described = 'core/machine/machine/contract/document.ts';
const other = 'core/machine/machine/contract/other.ts';
const kept = 'core/machine/machine/internal/application/kept.ts';
const schema = "import { Document } from '../../../kernel/schema/schema.ts';\n";
const memoryStore =
    "import { declare, kept as keeping } from '../../../../kernel/record/record.ts';\nimport { kept } from '../../contract/document.ts';\nexport const store = declare('machine.kept', keeping, kept);\n";
const unheld = (file: string): string =>
    `${file}: describes a document \`documents\` does not list: its properties are on no page of what is supported, and none is proved or pending`;

// value: the forms the T5-RULES-2F read found S-13 let pass: a record keyed by its folder, so a document of the same
// name in another file of it passed, and a description written through a name the file gives the schema's `Document`.
export const fixturesS13Reached: readonly Fixture[] = [
    {
        rule: 'S-13',
        breaks: 'a document a person writes, named as a record of the memory in another file of its folder',
        patch: {
            [described]: `${schema}export const kept = new Document<object>({ kind: 'kept' });\n`,
            [other]: `${schema}export const kept = new Document<object>({ kind: 'machinefile' });\n`,
            [kept]: memoryStore,
        },
        says: [unheld(other)],
    },
    {
        rule: 'S-13',
        breaks: 'a document described through the schema re-exported under another name',
        patch: {
            [other]: "export { Document as Doc } from '../../../kernel/schema/schema.ts';\n",
            [described]: "import { Doc } from './other.ts';\nexport const document = new Doc<object>({ kind: 'machinefile' });\n",
        },
        says: [unheld(other)],
    },
    {
        rule: 'S-13',
        breaks: 'a document described through the schema held under another name',
        patch: {
            [described]: `${schema}const Made = Document;\nexport const document = new Made<object>({ kind: 'machinefile' });\n`,
        },
        says: [unheld(described)],
    },
    {
        rule: 'S-13',
        breaks: 'a document described through the schema in brackets',
        patch: { [described]: `${schema}export const document = new (Document)<object>({ kind: 'machinefile' });\n` },
        says: [unheld(described)],
    },
];

const plugin = sound()['core/plugin/plugin.ts'] ?? '';
const retiredSaid =
    'core/plugin/plugin.ts: names a retired key: the keys a document no longer has are one list, in the `retired.ts` beside its description';
const loadsMore = (imported: string): string =>
    `core/plugin/retired.ts: imports [${imported}]: the list of retired keys imports the schema alone, and reads nothing`;
const saidRetired = "import { retired as said } from '../kernel/schema/schema.ts';\n";

// value: the forms the T5-RULES-2F read found S-14 let pass: a list of retired keys that loads a module by a loader
// K-01 knows, and a retired key taken out of the schema's namespace or reached by its written key.
export const fixturesS14Reached: readonly Fixture[] = [
    {
        rule: 'S-14',
        breaks: 'a list of retired keys that loads more than the schema through the require of Bun',
        patch: {
            'core/plugin/retired.ts': `${saidRetired}const fs = import.meta.require('node:fs');\nexport const retired = [said('colour', String(fs))];\n`,
        },
        says: [loadsMore('../kernel/schema/schema.ts ')],
    },
    {
        rule: 'S-14',
        breaks: 'a list of retired keys that calls require out of a list of expressions',
        patch: {
            'core/plugin/retired.ts': `${saidRetired}const fs = (0, require)('node:fs');\nexport const retired = [said('colour', String(fs))];\n`,
        },
        says: [loadsMore('../kernel/schema/schema.ts ')],
    },
    {
        rule: 'S-14',
        breaks: 'a retired key taken out of the namespace of the schema',
        patch: {
            'core/plugin/plugin.ts': `${plugin}import * as schema from '../kernel/schema/schema.ts';\nconst { retired } = schema;\nexport const gone = retired('colour', 'it is gone');\n`,
        },
        says: [retiredSaid],
    },
    {
        rule: 'S-14',
        breaks: 'a retired key reached by its written key on the namespace of the schema',
        patch: {
            'core/plugin/plugin.ts': `${plugin}import * as schema from '../kernel/schema/schema.ts';\nexport const gone = schema['retired']('colour', 'it is gone');\n`,
        },
        says: [retiredSaid],
    },
];
