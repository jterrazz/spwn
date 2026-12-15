import { packDocument } from '../../../core/machine/plugin/internal/domain/pack.ts';
import { document as pluginManifest } from '../../../core/plugin/manifest.ts';

export function brick(name: string, status: string, ...more: readonly string[]): string {
    return `brick: ${name}\npurpose: 'It is ${name}.'\nstatus: ${status}\nlanguage: typescript\n${more.join('')}`;
}

export function zone(name: string, ...more: readonly string[]): string {
    return `zone: ${name}\npurpose: 'It is ${name}.'\n${more.join('')}`;
}

export function face(name: string, status: string): string {
    return `face: ${name}\npurpose: 'It is ${name}.'\nstatus: ${status}\nlanguage: typescript\n`;
}

export function manifest(name: string, ...more: readonly string[]): string {
    return `extension: ${name}\nsummary: 'It is ${name}.'\napi: 0\nstatus: living\nspace: machine\n${more.join('')}`;
}

function members(...folders: readonly string[]): string {
    return `packages:\n${folders.map((folder) => `    - '${folder}'\n`).join('')}`;
}

export function member(name: string, more: Readonly<Record<string, unknown>> = {}): string {
    return `${JSON.stringify({ name, private: true, type: 'module', ...more }, null, 4)}\n`;
}

// value: the product's declaration, the order of its zones kept.
export const product =
    'product: spwn\nprogram: spwn\nzones: [core/kernel, core/extension, core/plugin, core/engine, core/machine, core/agent, core/os, primitives, extensions, ui, store, app]\nlaws: laws\nbeside: [docs]\n';

// value: what the manifest of accounts declares beside its name: the reach its owner granted, and its Machinefile key.
export const accountsMore = 'grants:\n    - host-files\nkeys:\n    - signins\n';

export const workspace = members(
    'core',
    'extensions',
    'primitives',
    'primitives/*/package',
    'app/engine',
    'app/cli',
    'packages/ssh2-types',
    'packages/test',
);

// value: the member that declares the transport library's types: its manifest, its declaration and its configuration.
const declarations = {
    'packages/ssh2-types/package.json': member('@types/ssh2', {
        devDependencies: { '@types/bun': '1.4.5' },
        exports: { '.': { types: './index.d.ts' } },
    }),
    'packages/ssh2-types/index.d.ts': "declare module 'ssh2' {\n    export const Server: unknown;\n}\n",
    'packages/ssh2-types/studio.config.ts': 'export default {};\n',
    'packages/ssh2-types/tsconfig.json': '{}\n',
};

// value: the cell's harness, a part of the test package: the public API of the package, the folder of the cell it
// reads, the marker's predicate, and one suite of a cell specification that declares two names and takes a folder
// from its cell.
const harness = {
    'packages/test/package.json': member('@spwn/test', {
        exports: {
            './cases': './double/src/cases.ts',
            './cell': './cell/src/index.ts',
            './double': './double/src/index.ts',
        },
    }),
    'packages/test/cell/src/index.ts': "export { cell } from './service.ts';\n",
    'packages/test/cell/src/service.ts':
        "import { existsSync } from 'node:fs';\nexport const cell = () => ({ folder: (name: string) => existsSync(`/run/spwn-box/${name}`) });\n",
    'packages/test/cell/src/linux/marker.regex':
        'github-actions throwaway runner, marked for TIER-R by amendment 61, [0-9]{4}\n',
    'packages/test/specification/specification.ts':
        'export const specification = { integration: (options: object) => ({ integration: options }) };\n',
    'packages/test/specs/cell/cell.specification.ts':
        "import { cell } from '../../cell/src/service.ts';\nimport { specification } from '../../specification/specification.ts';\n\nexport const { integration } = specification.integration({ services: { cell: cell() } });\n",
    'packages/test/specs/cell/box/box.spec.ts':
        "import { integration } from '../cell.specification.ts';\n\nconst said = 'a box';\n\ndescribe('box', () => {\n    test('one', () => {\n        integration.cell.folder(said);\n    });\n    test('two', () => {});\n});\n",
};

// value: the emulator, a part of the test package: its public API, the ledgers an extension reads, and one file of
// its source.
const emulator = {
    'packages/test/double/src/index.ts': "export { State } from './state.ts';\n",
    'packages/test/double/src/cases.ts': 'export const ledger = 0;\n',
    'packages/test/double/src/state.ts': 'export class State {}\n',
    'packages/test/specs/emulator/state.test.ts':
        "import { test } from 'bun:test';\nimport { State } from '../../double/src/state.ts';\n",
};

// value: what the zone of the core hands the others: a contract or a composition of a brick, a brick of the kernel,
// the API, the composed core, and the suite every extension runs.
export const coreExports: Readonly<Record<string, string>> = {
    '.': './core.ts',
    './agent/agent/contract': './agent/agent/contract/place.ts',
    './engine/specs/extensiontest': './engine/specs/extensiontest/suite.ts',
    './extension': './extension/index.ts',
    './extension/display': './extension/display.ts',
    './kernel/call': './kernel/call/call.ts',
    './kernel/command': './kernel/command/command.ts',
    './machine/machine': './machine/machine/composition.ts',
    './machine/machine/contract': './machine/machine/contract/list.ts',
};

export const primitivesExports = member('@spwn/primitives', {
    exports: { './board': './board/composition.ts', './board/contract': './board/contract/post.ts' },
});

export const engineZone = 'imports: [core/kernel, core/extension]\nholds:\n    - host\n    - specs\n';

export const osZone =
    'imports: [core/kernel, core/extension, core/engine, core/machine, core/agent, primitives]\nspace: os\n';

export const primitivesZone = zone('primitives', 'imports: [core/kernel]\n', 'standalone: true\n');

export const engineComposition =
    "import { host } from '../host/host.ts';\nimport type { Call } from '../../kernel/call/call.ts';\n";

export const rootSteps = 'core/engine/system/internal/application/root/steps.ts';

export const rootWire = 'core/engine/system/internal/application/root/wire.ts';

export const soundWire =
    'type Step = { readonly does: string; readonly run: readonly string[] };\nexport type Request = {\n    readonly askpass?: string;\n    readonly run?: readonly string[];\n    readonly steps?: readonly Step[];\n};\n';

export const localAdapter ='extensions/accounts/internal/infrastructure/local/local.ts';

// value: the one adapter listed as still reading a file outside the door.
export const readsOutside = 'extensions/storage/internal/infrastructure/local/folder.ts';

const kernel = {
    'core/kernel/zone.yaml': zone('core/kernel'),
    'core/kernel/call/README.md': '# call\n',
    'core/kernel/call/brick.yaml': brick('call', 'living', 'ring: vocabulary\n'),
    'core/kernel/call/call.ts': 'export type Call = string;\n',
    'core/kernel/command/brick.yaml': brick('command', 'living', 'ring: machinery\n', 'needs: [core/kernel/call]\n'),
    'core/kernel/command/command.ts': "import type { Call } from '../call/call.ts';\n",
    'core/kernel/command/__tests__/command.test.ts':
        "import { test } from 'bun:test';\nimport '../command.ts';\n",
};

// value: the pending list of a document with nothing proved yet: every proof it owes, as the oracle's
// `Documents[0].AllPending()` writes it.
function pendingAll(document: typeof pluginManifest | typeof packDocument): string {
    return document
        .properties()
        .flatMap((property) =>
            property.owes.map(
                (obligation) =>
                    `${document.named()} ${property.path === '' ? '.' : property.path} ${obligation}\n`,
            ),
        )
        .join('');
}

export const allPending = pendingAll(pluginManifest);

const apis = {
    'core/extension/zone.yaml': zone('core/extension', 'imports: [core/kernel]\n', 'api: true\n'),
    'core/extension/extension.ts': "import type { Call } from '../kernel/call/call.ts';\n",
    'core/extension/index.ts': "export type { Call } from './extension.ts';\n",
    'core/extension/display.ts': "export const mark = '';\n",
    'core/extension/strict.ts': 'export const strict = 0;\n',
    'core/plugin/zone.yaml': zone(
        'core/plugin',
        'imports: [core/kernel]\n',
        'api: true\n',
        'holds:\n    - specs\n',
    ),
    'core/plugin/plugin.ts': "import type { Call } from '../kernel/call/call.ts';\n",
    'core/plugin/specs/schema/pending.txt': allPending,
};

const engine = {
    'core/engine/zone.yaml': zone('core/engine', engineZone),
    'core/engine/host/host.ts': "import type { Api } from '../../extension/extension.ts';\n",
    'core/engine/specs/extensiontest/suite.ts': "import type { Api } from '../../../extension/extension.ts';\n",
    'core/engine/link/README.md': '# link\n',
    'core/engine/link/brick.yaml': brick('link', 'living'),
    'core/engine/link/internal/infrastructure/door/door.ts': "import { Server } from 'ssh2';\n",
    'core/engine/engine/brick.yaml': brick('engine', 'living', 'composes: true\nneeds: [core/kernel/call]\n'),
    'core/engine/engine/contract/extensions.ts': 'export type Extensions = readonly string[];\n',
    'core/engine/engine/composition.ts': engineComposition,
    'core/engine/engine/internal/infrastructure/process/process.ts': "export const named = 'process';\n",
    'core/engine/engine/__tests__/engine.test.ts':
        "import { test } from 'bun:test';\nimport '../composition.ts';\nimport '@spwn/extensions/example';\n",
    'core/engine/system/brick.yaml': brick('system', 'living', 'needs: [core/kernel/call]\n'),
    'core/engine/system/composition.ts': "import { peer } from './internal/infrastructure/local/peer.ts';\n",
    [rootSteps]: "const guardName = 'spwn-supervise';\nexport const guardIn = (folder: string): string => `${folder}/${guardName}`;\n",
    [rootWire]: soundWire,
    'core/engine/system/internal/infrastructure/local/door.ts':
        "const file = await import('../../../../../../.artifacts/door/linux-arm64.door', { with: { type: 'file' } });\nprocess.dlopen({ exports: {} }, String(file));\nexport const constants = {};\n",
    'core/engine/system/internal/infrastructure/local/peer.ts':
        "import type { constants } from './door.ts';\nexport const peer: typeof constants = {};\n",
    'core/engine/system/internal/infrastructure/local/__tests__/peer.test.ts':
        "import { test } from 'bun:test';\nimport { mkdtempSync } from 'node:fs';\nimport { constants } from '../door.ts';\n",
};

const machine = {
    'core/machine/zone.yaml': zone('core/machine', 'imports: [core/kernel, core/extension, core/engine]\n', 'space: machine\n'),
    'core/machine/machine/brick.yaml': brick('machine', 'living', 'needs: [core/kernel/call]\n'),
    'core/machine/machine/contract/list.ts': "import type { Call } from '../../../kernel/call/call.ts';\n",
    'core/machine/machine/composition.ts': "import type { List } from './contract/list.ts';\n",
    'core/machine/machine/specs/standin/standin.ts': "import { readFileSync } from 'node:fs';\nreadFileSync('x');\n",
    'core/machine/image/README.md': '# image\n',
    'core/machine/image/brick.yaml': brick('image', 'outline', 'needs: [core/machine/machine]\n'),
    'core/machine/setting/brick.yaml': brick('setting', 'living', 'needs: [core/kernel/call, core/machine/machine]\n'),
    'core/machine/setting/contract/set.ts': "import type { Call } from '../../../kernel/call/call.ts';\n",
    'core/machine/setting/internal/application/set.ts':
        "import type { Api } from '../../../../extension/extension.ts';\nimport type { List } from '../../../machine/contract/list.ts';\nimport type { Set } from '../../contract/set.ts';\n",
    'core/machine/setting/composition.ts': "import { set } from './internal/application/set.ts';\n",
    'core/machine/plugin/brick.yaml': brick('plugin', 'living', 'needs: [core/kernel/call]\n'),
    'core/machine/plugin/contract/plugins.ts': "import type { Call } from '../../../kernel/call/call.ts';\n",
    'core/machine/plugin/composition.ts': "import type { Plugins } from './contract/plugins.ts';\n",
    'core/machine/plugin/internal/domain/specs/schema/pending.txt': pendingAll(packDocument),
};

const spaces = {
    'core/agent/zone.yaml': zone('core/agent', 'imports: [core/kernel, core/extension, core/engine, core/machine]\n', 'space: agent\n'),
    'core/agent/agent/brick.yaml': brick('agent', 'living', 'needs: [core/kernel/call, core/machine/machine]\n'),
    'core/agent/agent/contract/place.ts': "import type { Call } from '../../../kernel/call/call.ts';\n",
    'core/agent/agent/internal/application/place.ts':
        "import type { List } from '../../../../machine/machine/contract/list.ts';\n",
    'core/os/zone.yaml': zone('core/os', osZone),
    'core/os/project/README.md': '# project\n',
    'core/os/project/brick.yaml': brick('project', 'outline'),
};

const core = {
    'core/README.md': '# core\n',
    'core/package.json': member('@spwn/core', { exports: coreExports }),
    'core/studio.config.ts': 'export default {};\n',
    'core/tsconfig.json': '{}\n',
    'core/core.ts':
        "import './engine/engine/composition.ts';\nimport './machine/machine/composition.ts';\nimport './machine/setting/composition.ts';\n",
    ...kernel,
    ...apis,
    ...engine,
    ...machine,
    ...spaces,
};

const primitives = {
    'primitives/package.json': primitivesExports,
    'primitives/zone.yaml': primitivesZone,
    'primitives/flow/README.md': '# flow\n',
    'primitives/flow/brick.yaml': brick('flow', 'outline'),
    'primitives/journal/brick.yaml': brick('journal', 'living', 'needs: [core/kernel/call]\n'),
    'primitives/journal/contract/journal.ts': "import type { Call } from '@spwn/core/kernel/call';\n",
    'primitives/board/brick.yaml': brick('board', 'living', 'needs: [core/kernel/call]\n'),
    'primitives/board/contract/post.ts': "import type { Call } from '@spwn/core/kernel/call';\n",
    'primitives/board/internal/domain/board.ts': "import type { Post } from '../../contract/post.ts';\n",
    'primitives/board/internal/application/board.ts': "import { board } from '../domain/board.ts';\n",
    'primitives/board/internal/infrastructure/files/files.ts':
        "import { constants } from 'node:fs';\nimport { board } from '../../application/board.ts';\n",
    'primitives/board/internal/infrastructure/files/__tests__/files.test.ts':
        "import { test } from 'bun:test';\nimport { files } from '../files.ts';\n",
    'primitives/board/specs/fake/fake.ts': "import { board } from '../../internal/domain/board.ts';\n",
    'primitives/board/composition.ts': "import { files } from './internal/infrastructure/files/files.ts';\n",
    'primitives/spec/brick.yaml': brick('spec', 'living'),
    'primitives/spec/package/package.json': member('@spwn/spec', { exports: { '.': './src/index.ts' } }),
    'primitives/spec/package/src/index.ts': "export { check } from './internal/application/check.ts';\n",
    'primitives/spec/package/src/internal/application/check.ts': 'export const check = 0;\n',
};

const extensions = {
    'extensions/package.json': member('@spwn/extensions', {
        exports: {
            './accounts': './accounts/extension.ts',
            './example': './example/extension.ts',
            './storage': './storage/extension.ts',
        },
    }),
    'extensions/zone.yaml': zone('extensions', 'imports: [core/extension]\n', 'extensions: true\n', 'specimen: example\n'),
    'extensions/example/extension.yaml': manifest('example'),
    'extensions/example/extension.ts':
        "import type { Api } from '@spwn/core/extension';\nexport function example(): void {}\n",
    'extensions/accounts/README.md': '# accounts\n',
    'extensions/accounts/extension.yaml': manifest('accounts', accountsMore),
    'extensions/accounts/extension.ts':
        "import type { Api } from '@spwn/core/extension';\nimport { signins } from './internal/application/signins.ts';\nimport { local } from './internal/infrastructure/local/local.ts';\nexport function accounts(): void {}\n",
    'extensions/accounts/contract/list.ts': "import type { Api } from '@spwn/core/extension';\n",
    'extensions/accounts/internal/domain/signin.ts': "export const signin = 'gh';\n",
    'extensions/accounts/internal/application/signins.ts':
        "import type { Api } from '@spwn/core/extension';\nimport type { List } from '../../contract/list.ts';\nimport { signin } from '../domain/signin.ts';\n",
    [localAdapter]: "import { constants } from 'node:fs';\n",
    'extensions/accounts/specs/fake/fake.ts': 'export const fake = 0;\n',
    'extensions/accounts/__tests__/accounts.test.ts':
        "import { test } from 'bun:test';\nimport '@spwn/core/engine/specs/extensiontest';\nimport { State } from '@spwn/test/double';\nimport '../extension.ts';\nimport '../specs/fake/fake.ts';\n",
    'extensions/accounts/display/contract.ts': 'export interface SignIns {}\n',
    'extensions/storage/extension.yaml': manifest('storage', 'grants:\n    - host-files\n'),
    'extensions/storage/extension.ts':
        "import type { Api } from '@spwn/core/extension';\nexport function storage(): void {}\n",
    [readsOutside]:
        "import { lstat, readdir } from 'node:fs/promises';\nexport const kept = async (folder: string) => (await readdir(folder)).length + (await lstat(folder)).size;\n",
};

const app = {
    'app/README.md': '# app\n',
    'app/program.yaml':
        "program: spwn\npurpose: 'It is app.'\nstatus: living\nlanguage: typescript\nfaces: [cli, desktop, engine]\nneeds: [core/kernel/command, core/engine/engine, core/machine/machine, primitives/board]\nimports: [core/kernel, core/extension, core/engine, core/machine, core/agent, primitives, extensions, ui, store]\n",
    'app/cli/face.yaml': face('cli', 'living'),
    'app/desktop/face.yaml': face('desktop', 'living'),
    'app/desktop/src/window.ts': "import { mark } from '@spwn/core/extension/display';\n",
    'app/engine/face.yaml': face('engine', 'living'),
    'app/engine/package.json': member('@spwn/engine'),
    'app/engine/engine.bin.ts':
        "import '@spwn/core';\nimport '@spwn/extensions/accounts';\nimport '@spwn/primitives/board';\n",
    'app/engine/infrastructure/inbound/socket.ts': "import { createServer } from 'node:net';\n",
    'app/cli/package.json': member('@spwn/cli'),
    'app/cli/spwn.bin.ts': "import '@spwn/core/kernel/command';\n",
    'app/cli/infrastructure/outbound/engine/engine.ts': "import { connect } from 'node:net';\n",
};

// value: a README that opens with its title and its purpose, `It is <title>.`, and says what it owns and never does.
export function readme(title: string, purpose = `It is ${title}.`): string {
    return `# ${title}\n\n${purpose}\n`;
}

function bordered(title: string): string {
    return `${readme(title)}\n## Owns\n\n- What it is.\n\n## Never\n\n- What it is not.\n`;
}

function outlined(title: string): string {
    return `${readme(title)}\n## Contract\n\n- Owns: what it will be.\n- Imports: nothing.\n- Imported by: nothing.\n`;
}

// value: the README of every unit of the tree, each as its declaration says it (D-01).
const readmes = {
    'core/README.md': '# core\n\nThe zones of the core.\n',
    ...Object.fromEntries(
        [
            'core/kernel',
            'core/extension',
            'core/plugin',
            'core/engine',
            'core/machine',
            'core/agent',
            'core/os',
            'primitives',
            'extensions',
            'ui',
            'store',
        ].map((zone) => [`${zone}/README.md`, bordered(zone)]),
    ),
    'app/README.md': `${readme('app')}\n## Owns\n\n- What it is.\n\n## Never\n\n- What it is not.\n`,
    'core/kernel/call/README.md': readme('call'),
    'core/kernel/command/README.md': readme('command'),
    ...Object.fromEntries(
        [
            ['core/engine/link', 'link'],
            ['core/engine/engine', 'engine'],
            ['core/engine/system', 'system'],
            ['core/machine/machine', 'machine'],
            ['core/machine/setting', 'setting'],
            ['core/machine/plugin', 'plugin'],
            ['core/agent/agent', 'agent'],
            ['primitives/journal', 'journal'],
            ['primitives/board', 'board'],
            ['primitives/spec', 'spec'],
            ['ui/theme', 'theme'],
            ['extensions/example', 'example'],
            ['extensions/accounts', 'accounts'],
            ['extensions/storage', 'storage'],
            ['app/cli', 'cli'],
            ['app/desktop', 'desktop'],
            ['app/engine', 'engine'],
        ].map(([folder, title]) => [`${folder}/README.md`, bordered(title ?? '')]),
    ),
    'core/machine/image/README.md': outlined('image'),
    'core/os/project/README.md': outlined('project'),
    'primitives/flow/README.md': outlined('flow'),
    'docs/guides/unit.yaml': "unit: guides\npurpose: 'It is guides.'\nstatus: living\n",
    'docs/guides/README.md': readme('guides'),
};

// value: the smallest tree that keeps every rule this engine holds: each fixture is this one with a single thing wrong.
export function sound(): Record<string, string> {
    return {
        'product.yaml': `${product}parts:\n    - {name: Machines, space: machine, state: running, home: [core/machine]}\n`,
        'package.json': member('spwn'),
        'pnpm-workspace.yaml': workspace,
        '__legacy__/MIGRATION.md':
            "| Path | Destination | Because |\n| --- | --- | --- |\n| `__legacy__/machines` | `core/machine/machine` | |\n| `__legacy__/apps/cli` | `deleted` | one program replaces it |\n",
        '__legacy__/machines/x.ts': "import 'commander';\n",
        'laws/README.md': '# the laws\n',
        ...core,
        ...primitives,
        ...extensions,
        ...emulator,
        ...harness,
        ...declarations,
        'ui/zone.yaml': zone('ui'),
        'ui/theme/brick.yaml': brick('theme', 'living'),
        'ui/theme/package/src/tone.ts': "export const tone = 'calm';\n",
        'store/zone.yaml': zone(
            'store',
            "imports: [core/plugin]\neffects: {purpose: 'It is an effect.'}\nkinds:\n    - {kind: plugins, purpose: 'It is plugins.', owner: core/machine/setting, status: living}\n",
        ),
        'store/plugins/README.md': readme('plugins'),
        'store/plugins/timezone.yaml':
            "kind: plugin\nsummary: 'The clock.'\nsettings:\n    - name: timezone\n      summary: 'The zone of the clock.'\n      effect: true\n",
        'store/plugins/timezone/effect.ts': "export const effect = (): string => 'timezone';\n",
        ...app,
        ...readmes,
    };
}
