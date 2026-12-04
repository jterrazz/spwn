import { accountsMore, manifest, product } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';
import { stood } from '../../__setup__/rules/oldprogram.ts';

const owner = 'core/engine/engine/internal/infrastructure/process/environment.ts';

const reads = (file: string, line: number, said: string): string =>
    `${file}: line ${String(line)} reads the environment, ${said}: only ${owner} reads it, and the home, the terminal's kind, the language and the terminal's PATH alone; a unit declares its section of the configuration and is handed its values`;

const signins = 'extensions/accounts/internal/application/signins.ts';
const composition = 'core/machine/machine/composition.ts';
const accounts = 'extensions/accounts/extension.yaml';
const leafSaid = "the program keeps its files under the one leaf `spwn-next`, and under nothing else of the roots the system gives it";
const asked = 'where the program keeps its files is asked once, by core/kernel/configuration, and every path is handed down from it';

export const fixturesK01: readonly Fixture[] = [
    {
        rule: 'K-01',
        breaks: 'the application of an extension that reads a variable',
        patch: {
            [signins]:
                "import type { Api } from '@spwn/core/extension';\nexport const endpoint = process.env.ACCOUNTS_ENDPOINT;\n",
        },
        says: [reads(signins, 2, 'process.env.ACCOUNTS_ENDPOINT')],
    },
    {
        rule: 'K-01',
        breaks: 'a brick of the core that reads a variable',
        patch: { [composition]: 'export const binary = Bun.env.TART;\n' },
        says: [reads(composition, 1, 'Bun.env.TART')],
    },
    {
        rule: 'K-01',
        breaks: 'a face that reads its own environment',
        patch: { 'app/desktop/src/window.ts': 'export const address = process.env.SPWN_ADDRESS;\n' },
        says: [reads('app/desktop/src/window.ts', 1, 'process.env.SPWN_ADDRESS')],
    },
    {
        rule: 'K-01',
        breaks: 'a display that reads the environment of its bundle',
        patch: { 'primitives/board/display/thread.ts': 'export const mode = import.meta.env.MODE;\n' },
        says: [reads('primitives/board/display/thread.ts', 1, 'import.meta.env.MODE')],
    },
    {
        rule: 'K-01',
        breaks: 'the generic UI of the command line that reads who it prints for',
        patch: { 'app/cli/presentation/ui/colour.ts': "export const plain = process.env['NO_COLOR'];\n" },
        says: [reads('app/cli/presentation/ui/colour.ts', 1, "process.env['NO_COLOR']")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that takes the environment out of the process by its name',
        patch: { [composition]: 'const { env } = process;\nexport const tart = env.TART;\n' },
        says: [reads(composition, 1, '{ env } = process')],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that imports the environment by its name from the module of the process',
        patch: {
            [composition]: "import { env as given } from 'node:process';\nexport const tart = given.TART;\n",
        },
        says: [reads(composition, 1, "import { env as given } from 'node:process';")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that reaches the environment through the namespace of the module of the process',
        patch: {
            [composition]: "import * as running from 'node:process';\nexport const tart = running.env.TART;\n",
        },
        says: [reads(composition, 2, 'running.env.TART')],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that reaches the environment through the module of the process imported whole',
        patch: { [composition]: "import own from 'process';\nexport const tart = own['env'].TART;\n" },
        says: [reads(composition, 2, "own['env'].TART")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that holds the module of the process by an import equal to a require',
        patch: { [composition]: "import own = require('node:process');\nexport const tart = own.env.TART;\n" },
        says: [reads(composition, 2, 'own.env.TART')],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that holds the module of the process by a call of require',
        patch: { [composition]: "const own = require('node:process');\nexport const tart = own.env.TART;\n" },
        says: [reads(composition, 1, "require('node:process')")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that reads the environment of the module of the process it requires in place',
        patch: { [composition]: "export const tart = require('process').env.TART;\n" },
        says: [reads(composition, 1, "require('process')")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that exports the whole module of the process again',
        patch: { [composition]: "export * from 'node:process';\n" },
        says: [reads(composition, 1, "export * from 'node:process';")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that exports the environment of the module of the process again',
        patch: { [composition]: "export { env as given } from 'process';\n" },
        says: [reads(composition, 1, "export { env as given } from 'process';")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that holds the module of the process by an import of it in place',
        patch: {
            [composition]: "const own = await import('node:process');\nexport const tart = own.env.TART;\n",
        },
        says: [reads(composition, 1, "import('node:process')")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that takes the environment out of the module of the process it imports in place',
        patch: { [composition]: "const { env } = await import('process');\nexport const tart = env.TART;\n" },
        says: [reads(composition, 1, "import('process')")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that reads the environment of the module of the process it imports in place',
        patch: { [composition]: "export const tart = (await import('node:process')).env.TART;\n" },
        says: [reads(composition, 1, "import('node:process')")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that takes the default out of the module of the process it imports in place',
        patch: {
            [composition]:
                "const { default: own } = await import('node:process');\nexport const tart = own.env.TART;\n",
        },
        says: [reads(composition, 1, "import('node:process')")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that reads the environment of the module of the process once its import in place is done',
        patch: {
            [composition]:
                "export const tart = import('node:process').then((own) => own.env.TART);\n",
        },
        says: [reads(composition, 1, "import('node:process')")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that holds the import in place of the module of the process before it awaits it',
        patch: {
            [composition]:
                "const pending = import('node:process');\nexport const tart = (await pending).env.TART;\n",
        },
        says: [reads(composition, 1, "import('node:process')")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that sets a name to the module of the process it imports in place after declaring it',
        patch: {
            [composition]:
                "let own;\nown = await import('node:process');\nexport const tart = own.env.TART;\n",
        },
        says: [reads(composition, 2, "import('node:process')")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that holds the module of the process by its default under another name',
        patch: {
            [composition]: "import { default as own } from 'node:process';\nexport const tart = own.env.TART;\n",
        },
        says: [reads(composition, 2, 'own.env.TART')],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that imports in place a module it names by a constant',
        patch: { [composition]: "const named = 'node:process';\nexport const tart = (await import(named)).env.TART;\n" },
        says: [reads(composition, 2, 'import(named)')],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that requires a module whose name it adds up',
        patch: { [composition]: "export const tart = require('node:' + 'process').env.TART;\n" },
        says: [reads(composition, 1, "require('node:' + 'process')")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that requires a module whose name it writes in a template',
        patch: { [composition]: "export const tart = require(`node:${'process'}`).env.TART;\n" },
        says: [reads(composition, 1, "require(`node:${'process'}`)")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that calls require out of a list of expressions',
        patch: { [composition]: "export const tart = (0, require)('process').env.TART;\n" },
        says: [reads(composition, 1, "(0, require)('process')")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that holds require under another name',
        patch: { [composition]: "const load = require;\nexport const tart = load('process').env.TART;\n" },
        says: [reads(composition, 1, 'require')],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that makes a require of its own',
        patch: {
            [composition]:
                "import { createRequire } from 'node:module';\nexport const tart = createRequire(import.meta.url)('process').env.TART;\n",
        },
        says: [reads(composition, 2, "createRequire(import.meta.url)('process')")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that holds a require it makes under a name',
        patch: {
            [composition]:
                "import { createRequire as made } from 'node:module';\nconst load = made(import.meta.url);\nexport const tart = load('process').env.TART;\n",
        },
        says: [reads(composition, 2, 'made(import.meta.url)')],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that loads the module of the process through the require of its module',
        patch: { [composition]: "export const tart = module.require('process').env.TART;\n" },
        says: [reads(composition, 1, "module.require('process')")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that loads the module of the process through the require of Bun',
        patch: { [composition]: "export const tart = import.meta.require('node:process').env.TART;\n" },
        says: [reads(composition, 1, "import.meta.require('node:process')")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that exports the default of the module of the process again',
        patch: { [composition]: "export { default as own } from 'node:process';\n" },
        says: [reads(composition, 1, "export { default as own } from 'node:process';")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that reaches the process through a key of the global object',
        patch: { [composition]: "export const tart = globalThis['process'].env.TART;\n" },
        says: [reads(composition, 1, "globalThis['process'].env.TART")],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that reaches the global object by a key it does not name',
        patch: { [composition]: "const named = 'process';\nexport const tart = globalThis[named].env.TART;\n" },
        says: [reads(composition, 2, 'globalThis[named]')],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that holds the process under another name',
        patch: { [composition]: 'const own = process;\nexport const tart = own.env.TART;\n' },
        says: [reads(composition, 1, 'process')],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that hands the process to a reader of keys',
        patch: { [composition]: "export const tart = Reflect.get(process, 'env').TART;\n" },
        says: [reads(composition, 1, 'process')],
    },
    {
        rule: 'K-01',
        breaks: 'a brick that reads a key of the process it does not name',
        patch: { [composition]: "const named = 'env';\nexport const tart = process[named].TART;\n" },
        says: [reads(composition, 2, 'process[named]')],
    },
    {
        rule: 'K-01',
        breaks: 'the one adapter of the environment that reads a variable other than the home',
        patch: { [owner]: 'export function shell(): string | undefined {\n    return process.env.SHELL;\n}\n' },
        says: [reads(owner, 2, 'process.env.SHELL')],
    },
    {
        rule: 'K-01',
        breaks: "a face that reads the terminal's PATH itself, not through the adapter",
        patch: { 'app/cli/path.ts': 'export const searched = process.env.PATH;\n' },
        says: [reads('app/cli/path.ts', 1, 'process.env.PATH')],
    },
    {
        rule: 'K-01',
        breaks: 'the one adapter of the environment that reaches the home through the module of the process it imports in place',
        patch: {
            [owner]:
                "export async function home(): Promise<string | undefined> {\n    return (await import('node:process')).env.HOME;\n}\n",
        },
        says: [reads(owner, 2, "import('node:process')")],
    },
];

const configuredAs = (key: string): string =>
    manifest('accounts', accountsMore, `configuration:\n    - ${key}\n`);

export const fixturesK02: readonly Fixture[] = [
    {
        rule: 'K-02',
        breaks: 'a configuration key named like a key of a Machinefile',
        patch: {
            [accounts]: configuredAs('signins'),
        },
        says: [
            `${accounts}: the configuration key signins has the name of the Machinefile key of extensions/accounts: how the program runs is neither a state of a machine nor what a machine should be`,
        ],
    },
    {
        rule: 'K-02',
        breaks: 'a configuration key named like a setting of the store',
        patch: {
            [accounts]: configuredAs('timezone'),
        },
        says: [
            `${accounts}: the configuration key timezone has the name of the setting timezone of store/plugins/timezone: how the program runs is neither a state of a machine nor what a machine should be`,
        ],
    },
];

const withProduct = (leaf: string): string => product.replace('leaf: spwn-next\n', leaf);

export const fixturesK05: readonly Fixture[] = [
    {
        rule: 'K-05',
        breaks: 'a brick that asks the system where the home is',
        patch: { [composition]: "import { homedir } from 'node:os';\nexport const home = homedir();\n" },
        says: [`${composition}: says homedir: ${asked}`],
    },
    {
        rule: 'K-05',
        breaks: 'a brick that names a folder of the library of a Mac',
        patch: { [composition]: "export const logs = 'Library/Logs/spwn';\n" },
        says: [`${composition}: names the folder Library/Logs/spwn: ${leafSaid}`],
    },
    {
        rule: 'K-05',
        breaks: 'a brick that joins a root by hand',
        patch: {
            [composition]:
                "import { join } from 'node:path';\nexport const state = (home: string): string => join(home, '.local', 'state');\n",
        },
        says: [`${composition}: says join(home, '.local': ${asked}`],
    },
    {
        rule: 'K-05',
        breaks: 'a product that names no leaf',
        patch: { 'product.yaml': withProduct('') },
        says: [
            'product.yaml: names no leaf: the one folder name the program keeps its files under, in lowercase letters, digits and dashes',
        ],
    },
    {
        rule: 'K-05',
        breaks: 'a leaf that is the name of the program',
        patch: { 'product.yaml': withProduct('leaf: spwn\n') },
        says: [
            'product.yaml: the leaf is `spwn`, the name of the program: the release this tree replaces keeps its files under that name, and the two share no path',
        ],
    },
    {
        rule: 'K-05',
        breaks: 'a brick that names another folder of the roots',
        patch: { [composition]: "export const socket = '~/.local/state/spwn/engine.sock';\n" },
        says: [`${composition}: names the folder .local/state/spwn: ${leafSaid}`],
    },
    {
        rule: 'K-05',
        breaks: 'a second place that writes the leaf',
        patch: { [composition]: "export const leaf = 'spwn-next';\n" },
        says: [
            `${composition}: writes the leaf \`spwn-next\`: one constant of core/kernel/configuration says it, and every path is built from that`,
        ],
    },
];

// value: what the three rules of the configuration leave alone: the one adapter reading the home, the kernel's brick
// of the configuration that names the leaf and its roots, the residue of the cut that names the old program's folder,
// a proof that hands a variable to a program it runs, and a plugin of the store that names its own file of `.config`.
export const configuredKept: Readonly<Record<string, string>> = {
    [owner]: 'export function home(): string | undefined {\n    return process.env.HOME;\n}\n',
    'core/kernel/configuration/place.ts':
        "import { homedir } from 'node:os';\nexport const leaf = 'spwn-next';\nexport const roots = ['.local/state', '.config'];\nexport const home = homedir();\n",
    'core/engine/engine/internal/application/old-install.ts':
        `export const oldPlaces = (home: string): readonly string[] => [\`\${home}/.local/state/${stood}\`];\n`,
    'core/machine/machine/__tests__/run.test.ts':
        "import { test } from 'bun:test';\nexport const env = { PATH: process.env.PATH, XDG_STATE_HOME: '/tmp/elsewhere' };\n",
    'store/plugins/git-identity/effect.ts': "export const own = '.config/git/spwn-identity';\n",
};
