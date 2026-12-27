import { accountsMore, brick, localAdapter, manifest, zone } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

const reachesHost =
    'an extension reaches the host in internal/infrastructure/ alone, under the grant host-files';

const machineBrick = 'packages/core/machine/machine/brick.yaml';

const machineDeclared = brick('machine', 'living', 'needs: [packages/core/kernel/call]\n');

const unsecret = 'a fixture is committed for everyone to read, so it carries a stand-in, never the secret';

// value: a token of GitHub, written in two halves so no file of the tree holds one whole.
const token = `ghp${'_abcdefghijklmnopqrstuvwxyz0123456789'}`;

// value: one stand-in of each other shape a secret is known by, each written in two halves for the same reason.
const shapes: readonly (readonly [string, string])[] = [
    ['a JSON web token', `eyJ${'hbGciOiJIUzI1NiJ9'}.eyJ${'zdWIiOiIxMjM0NTY3ODkwIn0'}`],
    ['a key of AWS', `AKIA${'ABCDEFGHIJKLMNOP'}`],
    ['a key of Tailscale', `tskey${'-auth-abcdefghijkl'}`],
    ['a key of an API', `sk${'-abcdefghijklmnopqrstuvwxyz'}`],
    ['a token of Slack', `xoxb${'-1234567890-abcdef'}`],
];

// value: crossings of A-03.
export const fixturesA03: readonly Fixture[] = [
    {
        rule: 'A-03',
        breaks: 'an extension that exports a second function',
        patch: {
            'packages/extensions/machines/storage/extension.ts':
                'export function storage(): void {}\nexport function reset(): void {}\n',
        },
        says: [
            'packages/extensions/machines/storage: exports [storage reset]: an extension exports one value, the function its extension.ts names after it',
        ],
    },
    {
        rule: 'A-03',
        breaks: 'an extension that exports a variable',
        patch: { 'packages/extensions/machines/storage/more.ts': 'export const fallback = 1;\n' },
        says: [
            'packages/extensions/machines/storage: exports [storage fallback]: an extension exports one value, the function its extension.ts names after it',
        ],
    },
    {
        rule: 'A-03',
        breaks: 'an extension that exports nothing',
        patch: { 'packages/extensions/machines/storage/extension.ts': 'function storage(): void {}\nstorage();\n' },
        says: [
            'packages/extensions/machines/storage: exports []: an extension exports one value, the function its extension.ts names after it',
        ],
    },
    {
        rule: 'A-03',
        breaks: 'an extension whose one export is a value and no function',
        patch: { 'packages/extensions/machines/storage/extension.ts': 'export const storage = {};\n' },
        says: [
            'packages/extensions/machines/storage: exports [storage]: an extension exports one value, the function its extension.ts names after it',
        ],
    },
    {
        rule: 'A-03',
        breaks: 'an extension that exports one function under another name',
        patch: { 'packages/extensions/machines/storage/extension.ts': 'export function other(): void {}\n' },
        says: [
            'packages/extensions/machines/storage: exports [other]: an extension exports one value, the function its extension.ts names after it',
        ],
    },
    {
        rule: 'A-03',
        breaks: 'an extension whose one function is in another root file',
        patch: {
            'packages/extensions/machines/storage/extension.ts': 'function storage(): void {}\nstorage();\n',
            'packages/extensions/machines/storage/more.ts': 'export function storage(): void {}\n',
        },
        says: [
            'packages/extensions/machines/storage: exports [storage]: an extension exports one value, the function its extension.ts names after it',
        ],
    },
    {
        rule: 'A-03',
        breaks: 'an extension that re-exports a name of another file',
        patch: { 'packages/extensions/machines/storage/more.ts': "export { helper } from './helper.ts';\n" },
        says: [
            'packages/extensions/machines/storage: exports [storage helper]: an extension exports one value, the function its extension.ts names after it',
        ],
    },
    {
        rule: 'A-03',
        breaks: 'an extension that exports a namespace',
        patch: { 'packages/extensions/machines/storage/more.ts': 'export namespace inner {}\n' },
        says: [
            'packages/extensions/machines/storage: exports [storage inner]: an extension exports one value, the function its extension.ts names after it',
        ],
    },
    {
        rule: 'A-03',
        breaks: 'an extension that exports an imported name',
        patch: { 'packages/extensions/machines/storage/more.ts': "export import inner = require('./inner.ts');\n" },
        says: [
            'packages/extensions/machines/storage: exports [storage inner]: an extension exports one value, the function its extension.ts names after it',
        ],
    },
];

// value: crossings of A-04: what reaches a machine or the host without the handle is the runtime's modules, and I-09
// refuses them by the same grant.
export const fixturesA04: readonly Fixture[] = [
    {
        rule: 'I-09',
        breaks: 'the application of an extension that runs a command by itself',
        patch: {
            'packages/extensions/machines/accounts/internal/application/signins.ts':
                "import { spawn } from 'node:child_process';\nexport const run = spawn;\n",
        },
        says: [
            `packages/extensions/machines/accounts/internal/application/signins.ts: imports node:child_process: ${reachesHost}`,
        ],
    },
    {
        rule: 'I-09',
        breaks: 'an adapter of an extension that opens a socket',
        patch: { [localAdapter]: "import { connect } from 'node:net';\nexport const open = connect;\n" },
        says: [
            `${localAdapter}: imports node:net: host-files reaches node:fs, node:fs/promises, node:path, node:os alone`,
        ],
    },
    {
        rule: 'I-09',
        breaks: "an adapter that touches the host's files without the grant",
        patch: { 'packages/extensions/machines/accounts/extension.yaml': manifest('accounts', 'keys:\n    - signins\n') },
        says: [
            `${localAdapter}: imports node:fs, and packages/extensions/machines/accounts/extension.yaml grants no host-files: ${reachesHost}`,
        ],
    },
    {
        rule: 'I-09',
        breaks: 'the value of an extension that reads the host',
        patch: {
            'packages/extensions/machines/storage/extension.ts':
                "import { homedir } from 'node:os';\nexport function storage(): string {\n    return homedir();\n}\n",
        },
        says: [`packages/extensions/machines/storage/extension.ts: imports node:os: ${reachesHost}`],
    },
];

// value: crossings of A-07.
export const fixturesA07: readonly Fixture[] = [
    {
        rule: 'A-07',
        breaks: 'a holder inside the API of extensions',
        patch: {
            'packages/core/extension/zone.yaml': zone(
                'packages/core/extension',
                'imports: [packages/core/kernel]\n',
                'api: true\n',
                'holds:\n    - host\n',
            ),
            'packages/core/extension/host/host.ts': "import type { Call } from '../index.ts';\nexport type Held = Call;\n",
        },
        says: [
            "packages/core/extension/zone.yaml: holds host: an API is a surface and holds no holder; what holds a part is the engine's",
        ],
    },
];

// value: crossings of A-08.
export const fixturesA08: readonly Fixture[] = [
    {
        rule: 'A-08',
        breaks: 'an extension that keeps a chain of steps of its own',
        patch: { 'packages/extensions/machines/accounts/migrations/0001.ts': 'export const step = 1;\n' },
        says: [
            "packages/extensions/machines/accounts/migrations/0001.ts: an extension keeps nothing only the owner can redo: a folder `migrations` is the engine's",
        ],
    },
    {
        rule: 'A-08',
        breaks: 'an extension that keeps a vault of its own',
        patch: {
            'packages/extensions/machines/accounts/internal/infrastructure/vault/keys.ts': 'export const keys = 1;\n',
        },
        says: [
            "packages/extensions/machines/accounts/internal/infrastructure/vault/keys.ts: an extension keeps nothing only the owner can redo: a folder `vault` is the engine's",
        ],
    },
];

// value: crossings of D-07.
export const fixturesD07: readonly Fixture[] = [
    {
        rule: 'D-07',
        breaks: 'an extension that says no space',
        patch: {
            'packages/extensions/machines/storage/extension.yaml': manifest('storage', 'grants:\n    - host-files\n').replace(
                'space: machine\n',
                '',
            ),
        },
        says: [
            'packages/extensions/machines/storage/extension.yaml: space "": an extension says which space it adds a capability to, one of [machine agent os]',
        ],
    },
    {
        rule: 'D-07',
        breaks: 'an extension in a space the product does not have',
        patch: {
            'packages/extensions/machines/storage/extension.yaml': manifest('storage', 'grants:\n    - host-files\n').replace(
                'space: machine',
                'space: cloud',
            ),
        },
        says: [
            'packages/extensions/machines/storage/extension.yaml: space "cloud": an extension says which space it adds a capability to, one of [machine agent os]',
        ],
    },
];

// value: crossings of D-08.
export const fixturesD08: readonly Fixture[] = [
    {
        rule: 'D-08',
        breaks: 'a record an extension keeps as a history',
        patch: {
            'packages/extensions/machines/accounts/extension.yaml': manifest('accounts', accountsMore, 'histories: [seen]\n'),
            [machineBrick]: `${machineDeclared}publishes:\n    records: [accounts.seen]\n`,
        },
        says: [
            `${machineBrick}: keeps the record accounts.seen, which packages/extensions/machines/accounts, as a history, keeps already: a record has one owner`,
        ],
    },
    {
        rule: 'D-08',
        breaks: 'a record two bricks keep',
        patch: {
            [machineBrick]: `${machineDeclared}publishes:\n    records: [machine.machines]\n`,
            'packages/core/machine/setting/brick.yaml': brick(
                'setting',
                'living',
                'needs: [packages/core/kernel/call, packages/core/machine/machine]\n',
                'publishes:\n    records: [machine.machines]\n',
            ),
        },
        says: [
            'packages/core/machine/setting/brick.yaml: keeps the record machine.machines, which packages/core/machine/machine keeps already: a record has one owner',
        ],
    },
    {
        rule: 'D-08',
        breaks: 'a primitive that keeps a record of another noun',
        patch: {
            'packages/primitives/board/brick.yaml': brick(
                'board',
                'living',
                'needs: [packages/core/kernel/call]\n',
                'publishes:\n    records: [machine.threads]\n',
            ),
        },
        says: [
            'packages/primitives/board/brick.yaml: keeps the record machine.threads: a primitive keeps only a record of its own noun, board',
        ],
    },
    {
        rule: 'D-08',
        breaks: 'a record with no store in its name',
        patch: { [machineBrick]: `${machineDeclared}publishes:\n    records: [machines]\n` },
        says: [
            `${machineBrick}: keeps the record "machines", which is not named \`<noun>.<store>\``,
        ],
    },
    {
        rule: 'D-08',
        breaks: 'a record kept by a unit of no space, outside the engine and the primitives',
        patch: {
            'packages/ui/theme/brick.yaml': brick('theme', 'living', 'publishes:\n    records: [theme.tones]\n'),
        },
        says: [
            'packages/ui/theme/brick.yaml: keeps the record theme.tones: a record is kept by a brick of the engine, of a space, or by a primitive of its own noun',
        ],
    },
];

// value: crossings of E-07.
export const fixturesE07: readonly Fixture[] = [
    {
        rule: 'E-07',
        breaks: 'a recorded session that holds a token',
        patch: {
            'packages/primitives/board/specs/gatewaytest/golden/session.json': `{"token": "${token}"}\n`,
        },
        says: [
            `packages/primitives/board/specs/gatewaytest/golden/session.json:1: holds a password written in clear: ${unsecret}`,
            `packages/primitives/board/specs/gatewaytest/golden/session.json:1: holds a token of GitHub: ${unsecret}`,
        ],
    },
    {
        rule: 'E-07',
        breaks: 'a golden that holds a private key',
        patch: {
            'packages/primitives/board/specs/gatewaytest/golden/key.txt': `-----BEGIN OPENSSH ${'PRIVATE KEY'}-----\nAAAA\n`,
        },
        says: [`packages/primitives/board/specs/gatewaytest/golden/key.txt:1: holds a private key: ${unsecret}`],
    },
    {
        rule: 'E-07',
        breaks: 'a line of code that holds a token',
        patch: {
            'packages/primitives/board/internal/infrastructure/files/token.ts': `\nexport const token = '${token}';\n`,
        },
        says: [
            `packages/primitives/board/internal/infrastructure/files/token.ts:2: holds a token of GitHub: ${unsecret}`,
        ],
    },
    {
        rule: 'E-07',
        breaks: 'a fixture of a test folder that holds a password in clear',
        patch: {
            'packages/extensions/machines/accounts/__fixtures__/signin.json': `{\n  "password": "${'hunter2'}hunter2"\n}\n`,
        },
        says: [
            `packages/extensions/machines/accounts/__fixtures__/signin.json:2: holds a password written in clear: ${unsecret}`,
        ],
    },
    {
        rule: 'E-07',
        breaks: 'a test of the root specs that holds a token',
        patch: { 'specs/stories/kept.test.ts': `export const token = '${token}';\n` },
        says: [`specs/stories/kept.test.ts:1: holds a token of GitHub: ${unsecret}`],
    },
    {
        rule: 'E-07',
        breaks: 'a test of the first folder of a zone, outside every zone, that holds a token',
        patch: { 'packages/core/specs/core/lists/lists.test.ts': `\n\nexport const token = '${token}';\n` },
        says: [`packages/core/specs/core/lists/lists.test.ts:3: holds a token of GitHub: ${unsecret}`],
    },
    {
        rule: 'E-07',
        breaks: 'a script of the laws that holds a token',
        patch: { 'laws/kept.ts': `export const token = '${token}';\n` },
        says: [`laws/kept.ts:1: holds a token of GitHub: ${unsecret}`],
    },
    ...shapes.map(([kind, secret]) => ({
        rule: 'E-07',
        breaks: `a line of code that holds ${kind}`,
        patch: { 'packages/primitives/board/internal/infrastructure/files/kept.ts': `export const kept = '${secret}';\n` },
        says: [`packages/primitives/board/internal/infrastructure/files/kept.ts:1: holds ${kind}: ${unsecret}`],
    })),
];
