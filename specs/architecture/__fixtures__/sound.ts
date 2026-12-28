import { packDocument } from '../../../packages/core/machine/plugin/internal/domain/pack.ts';
import { document as pluginManifest } from '../../../packages/core/plugin/manifest.ts';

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
    'product: spwn\nprogram: spwn\nzones: [packages/core/kernel, packages/core/extension, packages/core/plugin, packages/core/engine, packages/core/machine, packages/core/agent, packages/core/os, packages/primitives, packages/extensions, packages/ui, store, apps]\nlaws: laws\nbeside: [docs, packages/native]\n';

// value: what the manifest of accounts declares beside its name: the reach its owner granted, and its Machinefile key.
export const accountsMore = 'grants:\n    - host-files\nkeys:\n    - signins\n';

export const workspace = members(
    'packages/core',
    'packages/extensions',
    'packages/primitives',
    'packages/primitives/*/package',
    'apps/engine',
    'apps/cli',
    'packages/ssh2-types',
    'packages/test',
);

// value: the member that declares the transport library's types: its manifest, its declaration and its configuration.
const declarations = {
    'packages/ssh2-types/package.json': member('@types/ssh2', {
        devDependencies: { '@types/bun': '1.5.0' },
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
    './engine/extensiontest': './engine/__tests__/extensiontest/suite.ts',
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

export const engineZone = 'imports: [packages/core/kernel, packages/core/extension]\nholds:\n    - host\n    - __tests__\n    - specs\n';

export const osZone =
    'imports: [packages/core/kernel, packages/core/extension, packages/core/engine, packages/core/machine, packages/core/agent, packages/primitives]\nspace: os\n';

export const primitivesZone = zone('packages/primitives', 'imports: [packages/core/kernel]\n', 'standalone: true\n');

export const engineComposition =
    "import { host } from '../host/host.ts';\nimport type { Call } from '../../kernel/call/call.ts';\n";

export const rootSteps = 'packages/core/engine/system/internal/application/root/steps.ts';

export const rootWire = 'packages/core/engine/system/internal/application/root/wire.ts';

export const soundWire =
    'type Step = { readonly does: string; readonly input?: string; readonly run: readonly string[] };\nexport type Request = {\n    readonly askpass?: string;\n    readonly input?: string;\n    readonly run?: readonly string[];\n    readonly steps?: readonly Step[];\n};\n';

export const localAdapter ='packages/extensions/machines/accounts/internal/infrastructure/local/local.ts';

// value: the one adapter listed as still reading a file outside the door.
export const readsOutside = 'packages/extensions/machines/storage/internal/infrastructure/local/folder.ts';

const kernel = {
    'packages/core/kernel/zone.yaml': zone('packages/core/kernel'),
    'packages/core/kernel/call/README.md': '# call\n',
    'packages/core/kernel/call/brick.yaml': brick('call', 'living', 'ring: vocabulary\n'),
    'packages/core/kernel/call/call.ts': 'export type Call = string;\n',
    'packages/core/kernel/command/brick.yaml': brick('command', 'living', 'ring: machinery\n', 'needs: [packages/core/kernel/call]\n'),
    'packages/core/kernel/command/command.ts': "import type { Call } from '../call/call.ts';\n",
    'packages/core/kernel/command/__tests__/command.test.ts':
        "import { test } from 'bun:test';\nimport '../command.ts';\n",
};

// value: the pending list of a document with nothing proved yet: every proof it owes.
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
    'packages/core/extension/zone.yaml': zone('packages/core/extension', 'imports: [packages/core/kernel]\n', 'api: true\n'),
    'packages/core/extension/extension.ts': "import type { Call } from '../kernel/call/call.ts';\n",
    'packages/core/extension/index.ts': "export type { Call } from './extension.ts';\n",
    'packages/core/extension/display.ts': "export const mark = '';\n",
    'packages/core/extension/strict.ts': 'export const strict = 0;\n',
    'packages/core/plugin/zone.yaml': zone(
        'packages/core/plugin',
        'imports: [packages/core/kernel]\n',
        'api: true\n',
        'holds:\n    - __tests__\n    - specs\n',
    ),
    'packages/core/plugin/plugin.ts': "import type { Call } from '../kernel/call/call.ts';\n",
    'packages/core/plugin/specs/schema/pending.txt': allPending,
};

const engine = {
    'packages/core/engine/zone.yaml': zone('packages/core/engine', engineZone),
    'packages/core/engine/host/host.ts': "import type { Api } from '../../extension/extension.ts';\n",
    'packages/core/engine/__tests__/extensiontest/suite.ts': "import type { Api } from '../../../extension/extension.ts';\n",
    'packages/core/engine/link/README.md': '# link\n',
    'packages/core/engine/link/brick.yaml': brick('link', 'living'),
    'packages/core/engine/link/internal/infrastructure/door/door.ts': "import { Server } from 'ssh2';\n",
    'packages/core/engine/engine/brick.yaml': brick('engine', 'living', 'composes: true\nneeds: [packages/core/kernel/call]\n'),
    'packages/core/engine/engine/contract/extensions.ts': 'export type Extensions = readonly string[];\n',
    'packages/core/engine/engine/composition.ts': engineComposition,
    'packages/core/engine/engine/internal/infrastructure/process/process.ts': "export const named = 'process';\n",
    'packages/core/engine/engine/__tests__/engine.test.ts':
        "import { test } from 'bun:test';\nimport '../composition.ts';\nimport '@spwn/extensions/example';\n",
    'packages/core/engine/system/brick.yaml': brick('system', 'living', 'needs: [packages/core/kernel/call]\n'),
    'packages/core/engine/system/composition.ts': "import { peer } from './internal/infrastructure/local/peer.ts';\n",
    [rootSteps]: "const guardName = 'spwn-supervise';\nexport const guardIn = (folder: string): string => `${folder}/${guardName}`;\n",
    [rootWire]: soundWire,
    'packages/core/engine/system/internal/infrastructure/local/door.ts':
        "const file = await import('../../../../../../../.artifacts/door/linux-arm64.door', { with: { type: 'file' } });\nprocess.dlopen({ exports: {} }, String(file));\nexport const constants = {};\n",
    'packages/core/engine/system/internal/infrastructure/local/peer.ts':
        "import type { constants } from './door.ts';\nexport const peer: typeof constants = {};\n",
    'packages/core/engine/system/internal/infrastructure/local/__tests__/peer.test.ts':
        "import { test } from 'bun:test';\nimport { mkdtempSync } from 'node:fs';\nimport { constants } from '../door.ts';\n",
};

const machine = {
    'packages/core/machine/zone.yaml': zone('packages/core/machine', 'imports: [packages/core/kernel, packages/core/extension, packages/core/engine]\n', 'space: machine\n'),
    'packages/core/machine/machine/brick.yaml': brick('machine', 'living', 'needs: [packages/core/kernel/call]\n'),
    'packages/core/machine/machine/contract/list.ts': "import type { Call } from '../../../kernel/call/call.ts';\n",
    'packages/core/machine/machine/composition.ts': "import type { List } from './contract/list.ts';\n",
    'packages/core/machine/machine/specs/standin/standin.ts': "import { readFileSync } from 'node:fs';\nreadFileSync('x');\n",
    'packages/core/machine/image/README.md': '# image\n',
    'packages/core/machine/image/brick.yaml': brick('image', 'outline', 'needs: [packages/core/machine/machine]\n'),
    'packages/core/machine/setting/brick.yaml': brick('setting', 'living', 'needs: [packages/core/kernel/call, packages/core/machine/machine]\n'),
    'packages/core/machine/setting/contract/set.ts': "import type { Call } from '../../../kernel/call/call.ts';\n",
    'packages/core/machine/setting/internal/application/set.ts':
        "import type { Api } from '../../../../extension/extension.ts';\nimport type { List } from '../../../machine/contract/list.ts';\nimport type { Set } from '../../contract/set.ts';\n",
    'packages/core/machine/setting/composition.ts': "import { set } from './internal/application/set.ts';\n",
    'packages/core/machine/plugin/brick.yaml': brick('plugin', 'living', 'needs: [packages/core/kernel/call]\n'),
    'packages/core/machine/plugin/contract/plugins.ts': "import type { Call } from '../../../kernel/call/call.ts';\n",
    'packages/core/machine/plugin/composition.ts': "import type { Plugins } from './contract/plugins.ts';\n",
    'packages/core/machine/plugin/internal/domain/specs/schema/pending.txt': pendingAll(packDocument),
};

const spaces = {
    'packages/core/agent/zone.yaml': zone('packages/core/agent', 'imports: [packages/core/kernel, packages/core/extension, packages/core/engine, packages/core/machine]\n', 'space: agent\n'),
    'packages/core/agent/agent/brick.yaml': brick('agent', 'living', 'needs: [packages/core/kernel/call, packages/core/machine/machine]\n'),
    'packages/core/agent/agent/contract/place.ts': "import type { Call } from '../../../kernel/call/call.ts';\n",
    'packages/core/agent/agent/internal/application/place.ts':
        "import type { List } from '../../../../machine/machine/contract/list.ts';\n",
    'packages/core/os/zone.yaml': zone('packages/core/os', osZone),
    'packages/core/os/project/README.md': '# project\n',
    'packages/core/os/project/brick.yaml': brick('project', 'outline'),
};

const core = {
    'packages/core/README.md': '# packages/core\n',
    'packages/core/package.json': member('@spwn/core', { exports: coreExports }),
    'packages/core/studio.config.ts': 'export default {};\n',
    'packages/core/tsconfig.json': '{}\n',
    'packages/core/core.ts':
        "import './engine/engine/composition.ts';\nimport './machine/machine/composition.ts';\nimport './machine/setting/composition.ts';\n",
    ...kernel,
    ...apis,
    ...engine,
    ...machine,
    ...spaces,
};

const primitives = {
    'packages/primitives/package.json': primitivesExports,
    'packages/primitives/zone.yaml': primitivesZone,
    'packages/primitives/flow/README.md': '# flow\n',
    'packages/primitives/flow/brick.yaml': brick('flow', 'outline'),
    'packages/primitives/journal/brick.yaml': brick('journal', 'living', 'needs: [packages/core/kernel/call]\n'),
    'packages/primitives/journal/contract/journal.ts': "import type { Call } from '@spwn/core/kernel/call';\n",
    'packages/primitives/board/brick.yaml': brick('board', 'living', 'needs: [packages/core/kernel/call]\n'),
    'packages/primitives/board/contract/post.ts': "import type { Call } from '@spwn/core/kernel/call';\n",
    'packages/primitives/board/internal/domain/board.ts': "import type { Post } from '../../contract/post.ts';\n",
    'packages/primitives/board/internal/application/board.ts': "import { board } from '../domain/board.ts';\n",
    'packages/primitives/board/internal/infrastructure/files/files.ts':
        "import { constants } from 'node:fs';\nimport { board } from '../../application/board.ts';\n",
    'packages/primitives/board/internal/infrastructure/files/__tests__/files.test.ts':
        "import { test } from 'bun:test';\nimport { files } from '../files.ts';\n",
    'packages/primitives/board/specs/fake/fake.ts': "import { board } from '../../internal/domain/board.ts';\n",
    'packages/primitives/board/composition.ts': "import { files } from './internal/infrastructure/files/files.ts';\n",
    'packages/primitives/spec/brick.yaml': brick('spec', 'living'),
    'packages/primitives/spec/package/package.json': member('@spwn/spec', { exports: { '.': './src/index.ts' } }),
    'packages/primitives/spec/package/src/index.ts': "export { check } from './internal/application/check.ts';\n",
    'packages/primitives/spec/package/src/internal/application/check.ts': 'export const check = 0;\n',
};

const extensions = {
    'packages/extensions/package.json': member('@spwn/extensions', {
        exports: {
            './accounts': './machines/accounts/extension.ts',
            './example': './machines/example/extension.ts',
            './storage': './machines/storage/extension.ts',
        },
    }),
    'packages/extensions/zone.yaml': zone('packages/extensions', 'imports: [packages/core/extension]\n', 'extensions: true\n', 'domains: [machines]\n', 'specimen: example\n'),
    'packages/extensions/machines/example/extension.yaml': manifest('example'),
    'packages/extensions/machines/example/extension.ts':
        "import type { Api } from '@spwn/core/extension';\nexport function example(): void {}\n",
    'packages/extensions/machines/accounts/README.md': '# accounts\n',
    'packages/extensions/machines/accounts/extension.yaml': manifest('accounts', accountsMore),
    'packages/extensions/machines/accounts/extension.ts':
        "import type { Api } from '@spwn/core/extension';\nimport { signins } from './internal/application/signins.ts';\nimport { local } from './internal/infrastructure/local/local.ts';\nexport function accounts(): void {}\n",
    'packages/extensions/machines/accounts/contract/list.ts': "import type { Api } from '@spwn/core/extension';\n",
    'packages/extensions/machines/accounts/internal/domain/signin.ts': "export const signin = 'gh';\n",
    'packages/extensions/machines/accounts/internal/application/signins.ts':
        "import type { Api } from '@spwn/core/extension';\nimport type { List } from '../../contract/list.ts';\nimport { signin } from '../domain/signin.ts';\n",
    [localAdapter]: "import { constants } from 'node:fs';\n",
    'packages/extensions/machines/accounts/specs/fake/fake.ts': 'export const fake = 0;\n',
    'packages/extensions/machines/accounts/__tests__/accounts.test.ts':
        "import { test } from 'bun:test';\nimport '@spwn/core/engine/extensiontest';\nimport { State } from '@spwn/test/double';\nimport '../extension.ts';\nimport '../specs/fake/fake.ts';\n",
    'packages/extensions/machines/accounts/display/contract.ts': 'export interface SignIns {}\n',
    'packages/extensions/machines/storage/extension.yaml': manifest('storage', 'grants:\n    - host-files\n'),
    'packages/extensions/machines/storage/extension.ts':
        "import type { Api } from '@spwn/core/extension';\nexport function storage(): void {}\n",
    [readsOutside]:
        "import { lstat, readdir } from 'node:fs/promises';\nexport const kept = async (folder: string) => (await readdir(folder)).length + (await lstat(folder)).size;\n",
};

const app = {
    'apps/README.md': '# apps\n',
    'apps/program.yaml':
        "program: spwn\npurpose: 'It is apps.'\nstatus: living\nlanguage: typescript\nfaces: [cli, desktop, engine]\nneeds: [packages/core/kernel/command, packages/core/engine/engine, packages/core/machine/machine, packages/primitives/board]\nimports: [packages/core/kernel, packages/core/extension, packages/core/engine, packages/core/machine, packages/core/agent, packages/primitives, packages/extensions, packages/ui, store]\n",
    'apps/cli/face.yaml': face('cli', 'living'),
    'apps/desktop/face.yaml': face('desktop', 'living'),
    'apps/desktop/src/window.ts': "import { mark } from '@spwn/core/extension/display';\n",
    'apps/engine/face.yaml': face('engine', 'living'),
    'apps/engine/package.json': member('@spwn/engine'),
    'apps/engine/engine.bin.ts':
        "import '@spwn/core';\nimport '@spwn/extensions/accounts';\nimport '@spwn/primitives/board';\n",
    'apps/engine/infrastructure/inbound/socket.ts': "import { createServer } from 'node:net';\n",
    'apps/cli/package.json': member('@spwn/cli'),
    'apps/cli/spwn.bin.ts': "import '@spwn/core/kernel/command';\n",
    'apps/cli/infrastructure/outbound/engine/engine.ts': "import { connect } from 'node:net';\n",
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
    'packages/README.md': '# packages\n\nThe zones of the packages.\n',
    'packages/core/README.md': '# packages/core\n\nThe zones of the core.\n',
    ...Object.fromEntries(
        [
            'packages/core/kernel',
            'packages/core/extension',
            'packages/core/plugin',
            'packages/core/engine',
            'packages/core/machine',
            'packages/core/agent',
            'packages/core/os',
            'packages/primitives',
            'packages/extensions',
            'packages/ui',
            'store',
        ].map((zone) => [`${zone}/README.md`, bordered(zone)]),
    ),
    'apps/README.md': `${readme('apps')}\n## Owns\n\n- What it is.\n\n## Never\n\n- What it is not.\n`,
    'packages/core/kernel/call/README.md': readme('call'),
    'packages/core/kernel/command/README.md': readme('command'),
    ...Object.fromEntries(
        [
            ['packages/core/engine/link', 'link'],
            ['packages/core/engine/engine', 'engine'],
            ['packages/core/engine/system', 'system'],
            ['packages/core/machine/machine', 'machine'],
            ['packages/core/machine/setting', 'setting'],
            ['packages/core/machine/plugin', 'plugin'],
            ['packages/core/agent/agent', 'agent'],
            ['packages/primitives/journal', 'journal'],
            ['packages/primitives/board', 'board'],
            ['packages/primitives/spec', 'spec'],
            ['packages/ui/theme', 'theme'],
            ['packages/extensions/machines/example', 'example'],
            ['packages/extensions/machines/accounts', 'accounts'],
            ['packages/extensions/machines/storage', 'storage'],
            ['apps/cli', 'cli'],
            ['apps/desktop', 'desktop'],
            ['apps/engine', 'engine'],
        ].map(([folder, title]) => [`${folder}/README.md`, bordered(title ?? '')]),
    ),
    'packages/core/machine/image/README.md': outlined('image'),
    'packages/core/os/project/README.md': outlined('project'),
    'packages/primitives/flow/README.md': outlined('flow'),
    'docs/guides/unit.yaml': "unit: guides\npurpose: 'It is guides.'\nstatus: living\n",
    'docs/guides/README.md': readme('guides'),
};

// value: the smallest tree that keeps every rule this engine holds: each fixture is this one with a single thing wrong.
export function sound(): Record<string, string> {
    return {
        'product.yaml': `${product}parts:\n    - {name: Machines, space: machine, state: running, home: [packages/core/machine]}\n`,
        'package.json': member('spwn'),
        'pnpm-workspace.yaml': workspace,
        'outside/machines/x.ts': "import 'commander';\n",
        'laws/README.md': '# the laws\n',
        ...core,
        ...primitives,
        ...extensions,
        ...emulator,
        ...harness,
        ...declarations,
        'packages/ui/zone.yaml': zone('packages/ui'),
        'packages/ui/theme/brick.yaml': brick('theme', 'living'),
        'packages/ui/theme/package/src/tone.ts': "export const tone = 'calm';\n",
        'store/zone.yaml': zone(
            'store',
            "imports: [packages/core/plugin]\neffects: {purpose: 'It is an effect.'}\nkinds:\n    - {kind: plugins, domain: machines, purpose: 'It is plugins.', owner: packages/core/machine/setting, status: living}\n",
        ),
        'store/machines/plugins/README.md': readme('plugins'),
        'store/machines/plugins/timezone.yaml':
            "kind: plugin\nsummary: 'The clock.'\nsettings:\n    - name: timezone\n      summary: 'The zone of the clock.'\n      effect: true\n",
        'store/machines/plugins/timezone/effect.ts': "export const effect = (): string => 'timezone';\n",
        ...app,
        ...readmes,
    };
}
