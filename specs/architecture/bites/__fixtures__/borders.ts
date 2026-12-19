import { createHash } from 'node:crypto';

import { brick, coreExports, localAdapter, manifest, member, primitivesExports, sound, workspace, zone } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

const patchFile = 'specs/port/ssh-settle/ssh2@1.17.0.patch';

const patchText = 'a patch of ssh2\n';

const patchSum = createHash('sha256').update(patchText).digest('hex');

const patchedFile = 'specs/architecture/patched.txt';

const replaced = 'the workspace requires the listed libraries alone, and replaces none';

// value: a workspace that patches a dependency, with the patch's file; the file that names the patched dependencies.
function patching(key: string): Readonly<Record<string, string>> {
    return {
        'pnpm-workspace.yaml': `${workspace}\npatchedDependencies:\n    ${key}: ${patchFile}\n`,
        [patchFile]: patchText,
    };
}

export const namedPatch = { ...patching('ssh2@1.17.0'), [patchedFile]: `ssh2 1.17.0 ${patchSum} ADR-028 12\n` };

const contractAlone = 'a brick reaches another through its contract alone';

const exportsAlone = 'a zone exports the contracts and the compositions of its bricks alone';

const theApi =
    'an extension imports the two faces of the API (core/extension/index.ts, core/extension/display.ts) and itself';

const reachesHost = 'an extension reaches the host in internal/infrastructure/ alone, under the grant host-files';

const hostAlone = 'host-files reaches node:fs, node:fs/promises, node:path, node:os alone';

const notListed = 'a library the skeleton does not list for it';

const declaredExports = { '.': { types: './index.d.ts' } };

const declaresAlone =
    '@types/ssh2 holds declarations alone: no code, unpublished, and nothing a consumer installs beside it';

const unread = 'an import names its module in a literal, so that the graph reads it';

const spaceAlone = 'only `core/core.ts` names the bricks of the spaces';

// value: the program's declaration, needing beside the rest the spec brick, whose workspace package is its `package/`.
const specNeeded = (sound()['app/program.yaml'] ?? '').replace('primitives/board]', 'primitives/board, primitives/spec]');

// value: the program reaching the spec brick through `package/contract/`, the one door of a brick whose workspace
// value: package is its `package/` folder, which that package exports.
export const packageDoor = {
    'app/program.yaml': specNeeded,
    'app/desktop/src/window.ts': "import { check } from '@spwn/spec/contract';\n",
    'primitives/spec/package/package.json': member('@spwn/spec', {
        exports: { '.': './src/index.ts', './contract': './contract/check.ts' },
    }),
    'primitives/spec/package/contract/check.ts': "export { check } from '../src/index.ts';\n",
};

export const fixturesI04: readonly Fixture[] = [
    {
        rule: 'I-04',
        breaks: "a brick that imports a neighbour's internal",
        patch: {
            'core/agent/agent/internal/application/place.ts':
                "import '../../../../machine/machine/internal/application/place.ts';\n",
        },
        says: [
            `core/agent/agent/internal/application/place.ts: imports core/machine/machine/internal/application/place.ts: ${contractAlone}`,
        ],
    },
    {
        rule: 'I-04',
        breaks: 'an import the declaration does not need',
        patch: { 'core/agent/agent/brick.yaml': brick('agent', 'living', 'needs: [core/kernel/call]\n') },
        says: ['core/agent/agent/internal/application/place.ts: imports core/machine/machine, which core/agent/agent/brick.yaml does not need'],
    },
    {
        rule: 'I-04',
        breaks: 'a brick that links another brick whole',
        patch: { 'core/machine/setting/composition.ts': "import '../machine/composition.ts';\n" },
        says: [
            'core/machine/setting/composition.ts: imports the composition root of core/machine/machine, which a program or the brick that composes its zone alone lists: a brick reaches another through its contract',
        ],
    },
    {
        rule: 'I-04',
        breaks: "a zone that exports a brick's internal",
        patch: {
            'core/package.json': member('@spwn/core', {
                exports: { ...coreExports, './agent/agent': './agent/agent/internal/application/place.ts' },
            }),
        },
        says: [`core/package.json: exports ./agent/agent/internal/application/place.ts: ${exportsAlone}`],
    },
    {
        rule: 'I-04',
        breaks: 'a zone of effects that exports an effect around the list that names it, and not the list',
        patch: {
            'pnpm-workspace.yaml': `${workspace}    - 'store'\n`,
            'store/package.json': member('@spwn/store', {
                exports: { '.': './store.ts', './effect': './plugins/timezone/effect.ts' },
            }),
            'store/plugins/timezone/effect.ts': 'export const effect = 1;\n',
            'store/store.ts': "export { effect } from './plugins/timezone/effect.ts';\n",
        },
        says: [`store/package.json: exports ./plugins/timezone/effect.ts: ${exportsAlone}`],
    },
    {
        rule: 'I-04',
        breaks: 'a zone of effects that exports a root file other than the list that names them',
        patch: {
            'pnpm-workspace.yaml': `${workspace}    - 'store'\n`,
            'store/package.json': member('@spwn/store', { exports: { '.': './store.ts', './more': './more.ts' } }),
            'store/store.ts': 'export const effects = 1;\n',
            'store/more.ts': 'export const more = 1;\n',
        },
        says: [`store/package.json: exports ./more.ts: ${exportsAlone}`],
    },
    {
        rule: 'I-04',
        breaks: 'a zone of bricks that declares effects and exports its store.ts',
        patch: {
            'primitives/zone.yaml': zone('primitives', 'imports: [core/kernel]\n', 'standalone: true\n', "effects: {purpose: 'It is an effect.'}\n"),
            'primitives/package.json': member('@spwn/primitives', {
                exports: { './board': './board/composition.ts', './board/contract': './board/contract/post.ts', './store': './store.ts' },
            }),
            'primitives/store.ts': 'export const effects = 1;\n',
        },
        says: [`primitives/package.json: exports ./store.ts: ${exportsAlone}`],
    },
    {
        rule: 'I-04',
        breaks: 'a product file of the store that imports the proofs of another member',
        patch: {
            'pnpm-workspace.yaml': `${workspace}    - 'store'\n`,
            'core/package.json': member('@spwn/core', {
                exports: { ...coreExports, './plugin/effecttest': './plugin/specs/effecttest/proof/__setup__/effecttest.ts' },
            }),
            'core/plugin/specs/effecttest/proof/__setup__/effecttest.ts': 'export const proves = 1;\n',
            'store/package.json': member('@spwn/store', { exports: { '.': './store.ts' } }),
            'store/store.ts': "import '@spwn/core/plugin/effecttest';\n",
        },
        says: [
            'store/store.ts: imports core/plugin/specs/effecttest/proof/__setup__/effecttest.ts, under the specs of core: a file of a product never reaches the proofs of another member',
        ],
    },
    {
        rule: 'I-04',
        breaks: 'a zone that exports, through a pattern, what is behind a contract',
        patch: { 'core/package.json': member('@spwn/core', { exports: { ...coreExports, './machine/*': './machine/*.ts' } }) },
        says: [`core/package.json: exports ./machine/setting/internal/application/set.ts: ${exportsAlone}`],
    },
    {
        rule: 'I-04',
        breaks: 'an import that leaves its member by its path',
        patch: { 'extensions/accounts/contract/list.ts': "import type { Api } from '../../../core/extension/extension.ts';\n" },
        says: [
            'extensions/accounts/contract/list.ts: imports core/extension/extension.ts by its path, out of extensions: another member is reached by its package',
        ],
    },
    {
        rule: 'I-04',
        breaks: 'an import of what the package of a zone does not export',
        patch: { 'primitives/board/contract/post.ts': "import type { Call } from '@spwn/core/kernel/call/internal';\n" },
        says: ['primitives/board/contract/post.ts: imports @spwn/core/kernel/call/internal, which @spwn/core does not export'],
    },
    {
        rule: 'I-04',
        breaks: "a program that imports a brick's package around its package/contract/",
        patch: { 'app/program.yaml': specNeeded, 'app/desktop/src/window.ts': "import { check } from '@spwn/spec';\n" },
        says: [`app/desktop/src/window.ts: imports primitives/spec/package/src/index.ts: ${contractAlone}`],
    },
];

export const fixturesI05: readonly Fixture[] = [
    {
        rule: 'I-05',
        breaks: 'code of an extension outside every layer',
        patch: { 'extensions/accounts/store/x.ts': 'export const x = 1;\n' },
        says: ['extensions/accounts/store/x.ts: in no layer of the brick'],
    },
    {
        rule: 'I-05',
        breaks: 'a test of a folder that is no layer',
        patch: { 'primitives/board/helpers/__tests__/x.test.ts': "import '../../composition.ts';\n" },
        says: ['primitives/board/helpers/__tests__/x.test.ts: in no layer of the brick'],
    },
];

export const fixturesI07: readonly Fixture[] = [
    {
        rule: 'I-07',
        breaks: 'an application that speaks the machinery of the kernel',
        patch: {
            'primitives/board/brick.yaml': brick('board', 'living', 'needs: [core/kernel/call, core/kernel/command]\n'),
            'primitives/board/internal/application/board.ts': "import { command } from '@spwn/core/kernel/command';\n",
        },
        says: [
            'primitives/board/internal/application/board.ts: imports core/kernel/command, machinery of core: a contract, a domain and an application speak its vocabulary alone',
        ],
    },
];

export const fixturesI09: readonly Fixture[] = [
    {
        rule: 'I-09',
        breaks: 'an extension that imports a brick of the core',
        patch: { 'extensions/accounts/internal/application/signins.ts': "import type { List } from '@spwn/core/machine/machine/contract';\n" },
        says: [`extensions/accounts/internal/application/signins.ts: imports @spwn/core/machine/machine/contract: ${theApi}`],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that imports another',
        patch: { 'extensions/storage/extension.ts': "import type { List } from '../accounts/contract/list.ts';\n" },
        says: ['extensions/storage/extension.ts: imports extensions/accounts/contract/list.ts: an extension never imports another'],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that imports the kernel',
        patch: { 'extensions/accounts/contract/list.ts': "import type { Call } from '@spwn/core/kernel/call';\n" },
        says: [`extensions/accounts/contract/list.ts: imports @spwn/core/kernel/call: ${theApi}`],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that imports how the core hosts it',
        patch: { 'extensions/accounts/extension.ts': "import { host } from '@spwn/core/engine/host';\n" },
        says: [`extensions/accounts/extension.ts: imports @spwn/core/engine/host: ${theApi}`],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that imports a library',
        patch: { 'extensions/accounts/internal/domain/signin.ts': "import { parse } from 'yaml';\n" },
        says: [`extensions/accounts/internal/domain/signin.ts: imports yaml: ${theApi}`],
    },
    {
        rule: 'I-09',
        breaks: 'code of an extension that is no proof and imports the suite',
        patch: { 'extensions/accounts/extension.ts': "import '@spwn/core/engine/specs/extensiontest';\n" },
        says: [`extensions/accounts/extension.ts: imports @spwn/core/engine/specs/extensiontest: ${theApi}`],
    },
    {
        rule: 'I-09',
        breaks: 'code of an extension that is no proof and imports the emulator',
        patch: { 'extensions/accounts/extension.ts': "import '@spwn/test/double';\n" },
        says: [`extensions/accounts/extension.ts: imports @spwn/test/double: ${theApi}`],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that loads another by a dynamic import',
        patch: { 'extensions/accounts/extension.ts': "export const other = await import('@spwn/extensions/storage');\n" },
        says: ['extensions/accounts/extension.ts: imports extensions/storage/extension.ts: an extension never imports another'],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that re-exports another',
        patch: { 'extensions/accounts/contract/list.ts': "export type { Api } from '../../storage/extension.ts';\n" },
        says: ['extensions/accounts/contract/list.ts: imports extensions/storage/extension.ts: an extension never imports another'],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that requires another',
        patch: { 'extensions/accounts/contract/list.ts': "export const other = require('../../storage/extension.ts');\n" },
        says: ['extensions/accounts/contract/list.ts: imports extensions/storage/extension.ts: an extension never imports another'],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that imports a file of the API behind its faces',
        patch: {
            'core/package.json': member('@spwn/core', {
                exports: { ...coreExports, './extension/strict': './extension/strict.ts' },
            }),
            'extensions/accounts/internal/application/signins.ts': "import { strict } from '@spwn/core/extension/strict';\n",
        },
        says: [`extensions/accounts/internal/application/signins.ts: imports @spwn/core/extension/strict: ${theApi}`],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that reaches the host outside its adapters',
        patch: { 'extensions/accounts/internal/domain/signin.ts': "import { join } from 'node:path';\n" },
        says: [`extensions/accounts/internal/domain/signin.ts: imports node:path: ${reachesHost}`],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that reaches Bun from its composition',
        patch: { 'extensions/storage/extension.ts': "import { Database } from 'bun:sqlite';\n" },
        says: [`extensions/storage/extension.ts: imports bun:sqlite: ${reachesHost}`],
    },
    {
        rule: 'I-09',
        breaks: 'an adapter of an extension whose owner granted no host-files',
        patch: { 'extensions/example/internal/infrastructure/disk/disk.ts': "import { statfs } from 'node:fs';\n" },
        says: [
            `extensions/example/internal/infrastructure/disk/disk.ts: imports node:fs, and extensions/example/extension.yaml grants no host-files: ${reachesHost}`,
        ],
    },
    {
        rule: 'I-09',
        breaks: 'an adapter of an extension whose grant of host-files was taken away',
        patch: { 'extensions/accounts/extension.yaml': manifest('accounts') },
        says: [
            `extensions/accounts/internal/infrastructure/local/local.ts: imports node:fs, and extensions/accounts/extension.yaml grants no host-files: ${reachesHost}`,
        ],
    },
    ...['node:vm', 'node:worker_threads', 'node:cluster', 'node:inspector', 'node:dns', 'undici', 'node:process'].map(
        (module): Fixture => ({
            rule: 'I-09',
            breaks: `an adapter granted host-files that imports ${module}`,
            patch: { [localAdapter]: `import * as reached from '${module}';\n` },
            says: [`${localAdapter}: imports ${module}: ${hostAlone}`],
        }),
    ),
    {
        rule: 'I-09',
        breaks: "an extension's code that imports its own test, which reaches the host",
        patch: {
            'extensions/accounts/internal/application/signins.ts': "import '../../__tests__/accounts.test.ts';\n",
        },
        says: [
            "extensions/accounts/internal/application/signins.ts: imports extensions/accounts/__tests__/accounts.test.ts: an extension's code never imports a proof of its own, which reaches what its code may not",
        ],
    },
    {
        rule: 'I-09',
        breaks: "an extension's code that imports its own specs, which reach the emulator",
        patch: { 'extensions/accounts/extension.ts': "import { fake } from './specs/fake/fake.ts';\n" },
        says: [
            "extensions/accounts/extension.ts: imports extensions/accounts/specs/fake/fake.ts: an extension's code never imports a proof of its own, which reaches what its code may not",
        ],
    },
    {
        rule: 'I-09',
        breaks: "an extension that loads the host by Bun's import.meta.require",
        patch: { 'extensions/accounts/internal/domain/signin.ts': "export const fs = import.meta.require('node:fs');\n" },
        says: [`extensions/accounts/internal/domain/signin.ts: imports node:fs: ${reachesHost}`],
    },
    {
        rule: 'I-09',
        breaks: "an extension that loads the host by the runtime's process.getBuiltinModule",
        patch: { 'extensions/accounts/internal/domain/signin.ts': "export const fs = process.getBuiltinModule('fs');\n" },
        says: [`extensions/accounts/internal/domain/signin.ts: imports fs: ${reachesHost}`],
    },
    {
        rule: 'I-09',
        breaks: "an extension that loads the host by the runtime's process read through a chain of the global object",
        patch: {
            'extensions/accounts/internal/domain/signin.ts': "export const fs = global.globalThis.self.process.getBuiltinModule('fs');\n",
        },
        says: [`extensions/accounts/internal/domain/signin.ts: imports fs: ${reachesHost}`],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that names another in a type',
        patch: { 'extensions/accounts/contract/list.ts': "export type Other = typeof import('../../storage/extension.ts');\n" },
        says: ['extensions/accounts/contract/list.ts: imports extensions/storage/extension.ts: an extension never imports another'],
    },
];

export const fixturesI10: readonly Fixture[] = [
    {
        rule: 'I-10',
        breaks: 'an import of what is replaced',
        patch: { 'core/kernel/call/call.ts': "import '../../../__legacy__/machines/x.ts';\n" },
        says: ['core/kernel/call/call.ts: imports __legacy__/machines/x.ts, which is not the skeleton'],
    },
    {
        rule: 'I-10',
        breaks: 'a file beside the one bridge that imports what is replaced',
        patch: { 'app/desktop/src/infrastructure/outbound/engine.ts': "import '../../../../../__legacy__/machines/x.ts';\n" },
        says: ['app/desktop/src/infrastructure/outbound/engine.ts: imports __legacy__/machines/x.ts, which is not the skeleton'],
    },
    {
        rule: 'I-10',
        breaks: 'an import of a package outside every zone',
        patch: { 'core/kernel/call/call.ts': "import '../../../packages/world/index.ts';\n" },
        says: ['core/kernel/call/call.ts: imports packages/world/index.ts, which is not the skeleton'],
    },
    {
        rule: 'I-10',
        breaks: 'a library the skeleton does not list',
        patch: { 'core/kernel/call/call.ts': "import { Command } from 'commander';\n" },
        says: [`core/kernel/call/call.ts: imports commander, ${notListed}`],
    },
    {
        rule: 'I-10',
        breaks: 'a listed library in a place that may not import it',
        patch: { 'core/kernel/call/call.ts': "import { useState } from 'react';\n" },
        says: [`core/kernel/call/call.ts: imports react, ${notListed}`],
    },
    {
        rule: 'I-10',
        breaks: 'the transport library imported by the link brick outside the folder of its transport',
        patch: {
            'core/engine/link/internal/application/gateway/transport.ts':
                "import type { Server } from 'ssh2';\n",
        },
        says: [`core/engine/link/internal/application/gateway/transport.ts: imports ssh2, ${notListed}`],
    },
    {
        rule: 'I-10',
        breaks: 'the transport library imported by another brick',
        patch: { 'core/engine/host/host.ts': "import { Client } from 'ssh2';\n" },
        says: [`core/engine/host/host.ts: imports ssh2, ${notListed}`],
    },
    {
        rule: 'I-10',
        breaks: 'a part of the command line beside the adapter that reads its messages, that imports the reader',
        patch: { 'app/cli/presentation/ui/table.ts': "import { parse } from 'yaml';\n" },
        says: [`app/cli/presentation/ui/table.ts: imports yaml, ${notListed}`],
    },
    {
        rule: 'I-10',
        breaks: 'a module that replaces a path',
        patch: { 'pnpm-workspace.yaml': `${workspace}\noverrides:\n    yaml: 2.0.0\n` },
        says: ['pnpm-workspace.yaml: overrides yaml: the workspace requires the listed libraries alone, and replaces none'],
    },
    {
        rule: 'I-10',
        breaks: 'a patched dependency that no line of patched.txt names',
        patch: patching('ssh2@1.17.0'),
        says: [`pnpm-workspace.yaml: patchedDependencies ssh2@1.17.0: ${patchedFile} names no ssh2 at 1.17.0: ${replaced}`],
    },
    {
        rule: 'I-10',
        breaks: 'a patched dependency named with the sha of another patch',
        patch: { ...patching('ssh2@1.17.0'), [patchedFile]: `ssh2 1.17.0 ${'0'.repeat(64)} ADR-028 12\n` },
        says: [`pnpm-workspace.yaml: patchedDependencies ssh2@1.17.0: the patch ${patchFile} has sha256 ${patchSum}, and ${patchedFile} names ${'0'.repeat(64)}`],
    },
    {
        rule: 'I-10',
        breaks: 'a patched dependency whose version moved past its line',
        patch: { ...patching('ssh2@1.17.1'), [patchedFile]: `ssh2 1.17.0 ${patchSum} ADR-028 12\n` },
        says: [
            `pnpm-workspace.yaml: patchedDependencies ssh2@1.17.1: ${patchedFile} names no ssh2 at 1.17.1: ${replaced}`,
            `${patchedFile}:1: names ssh2 at 1.17.0, which pnpm-workspace.yaml does not patch`,
        ],
    },
    {
        rule: 'I-10',
        breaks: 'a line of patched.txt that carries no record and no amendment',
        patch: { ...patching('ssh2@1.17.0'), [patchedFile]: `ssh2 1.17.0 ${patchSum}\n` },
        says: [
            `${patchedFile}:1: \`ssh2 1.17.0 ${patchSum}\` is no \`<name> <exact version> <sha256> <ADR-NNN> <amendment>\``,
            `pnpm-workspace.yaml: patchedDependencies ssh2@1.17.0: ${patchedFile} names no ssh2 at 1.17.0: ${replaced}`,
        ],
    },
    {
        rule: 'I-10',
        breaks: 'a line of patched.txt that names a range where an exact version is due',
        patch: { ...patching('ssh2@1.17.0'), [patchedFile]: `ssh2 ^1.17.0 ${patchSum} ADR-028 12\n` },
        says: [
            `${patchedFile}:1: \`ssh2 ^1.17.0 ${patchSum} ADR-028 12\` is no \`<name> <exact version> <sha256> <ADR-NNN> <amendment>\``,
            `pnpm-workspace.yaml: patchedDependencies ssh2@1.17.0: ${patchedFile} names no ssh2 at 1.17.0: ${replaced}`,
        ],
    },
    {
        rule: 'I-10',
        breaks: 'a patched dependency named with a patch file that is not in the tree',
        patch: {
            'pnpm-workspace.yaml': `${workspace}\npatchedDependencies:\n    ssh2@1.17.0: ${patchFile}\n`,
            [patchedFile]: `ssh2 1.17.0 ${patchSum} ADR-028 12\n`,
        },
        says: [`pnpm-workspace.yaml: patchedDependencies ssh2@1.17.0: the patch ${patchFile} is not in the tree`],
    },
    {
        rule: 'I-10',
        breaks: 'a module that requires another library',
        patch: {
            'primitives/package.json': primitivesExports.replace('"private": true,', '"private": true,\n    "dependencies": { "commander": "1.0.0" },'),
        },
        says: ['primitives/package.json: depends on commander: the workspace requires the listed libraries alone, and replaces none'],
    },
    {
        rule: 'I-10',
        breaks: 'an import whose module is a value',
        patch: { 'core/kernel/call/call.ts': "const name = 'x';\nexport const loaded = await import(name);\n" },
        says: [`core/kernel/call/call.ts: imports by import(name): ${unread}`],
    },
    {
        rule: 'I-10',
        breaks: 'a require whose module is a value',
        patch: { 'core/kernel/call/call.ts': "const name = 'x';\nexport const loaded = require(name);\n" },
        says: [`core/kernel/call/call.ts: imports by require(name): ${unread}`],
    },
    {
        rule: 'I-10',
        breaks: 'code in the member that declares the transport library',
        patch: { 'packages/ssh2-types/index.ts': 'export const signed = true;\n' },
        says: [`packages/ssh2-types/index.ts: is no declaration: ${declaresAlone}`],
    },
    {
        rule: 'I-10',
        breaks: 'a script of the member that declares the transport library, below its root',
        patch: { 'packages/ssh2-types/lib/protocol/constants.js': 'export const SUPPORTED_KEX = [];\n' },
        says: [`packages/ssh2-types/lib/protocol/constants.js: is no declaration: ${declaresAlone}`],
    },
    {
        rule: 'I-10',
        breaks: 'the member that declares the transport library, published',
        patch: {
            'packages/ssh2-types/package.json': `${JSON.stringify({ name: '@types/ssh2', exports: { '.': { types: './index.d.ts' } } }, null, 4)}\n`,
        },
        says: [`packages/ssh2-types/package.json: is not private: ${declaresAlone}`],
    },
    {
        rule: 'I-10',
        breaks: 'the member that declares the transport library, with what a consumer installs beside it',
        patch: {
            'packages/ssh2-types/package.json': member('@types/ssh2', {
                dependencies: { ssh2: '1.17.0' },
                exports: declaredExports,
                peerDependencies: { '@types/node': '26.6.5' },
            }),
        },
        says: [
            `packages/ssh2-types/package.json: dependencies names ssh2: ${declaresAlone}`,
            `packages/ssh2-types/package.json: peerDependencies names @types/node: ${declaresAlone}`,
        ],
    },
    {
        rule: 'I-10',
        breaks: 'code in the member that declares the transport library, named as a configuration of a tool',
        patch: { 'packages/ssh2-types/vite.config.ts': 'export const signed = true;\n' },
        says: [`packages/ssh2-types/vite.config.ts: is no declaration: ${declaresAlone}`],
    },
    {
        rule: 'I-10',
        breaks: 'the member that declares the transport library, with a script, an entry and a command',
        patch: {
            'packages/ssh2-types/package.json': member('@types/ssh2', {
                bin: { ssh2: './index.js' },
                exports: declaredExports,
                main: './index.js',
                scripts: { postinstall: 'node index.js' },
            }),
        },
        says: [
            `packages/ssh2-types/package.json: scripts is set: ${declaresAlone}`,
            `packages/ssh2-types/package.json: main is set: ${declaresAlone}`,
            `packages/ssh2-types/package.json: bin is set: ${declaresAlone}`,
        ],
    },
    {
        rule: 'I-10',
        breaks: 'the member that declares the transport library, exporting code beside its declarations',
        patch: {
            'packages/ssh2-types/package.json': member('@types/ssh2', {
                exports: { '.': { default: './index.js', types: './index.d.ts' } },
            }),
        },
        says: [`packages/ssh2-types/package.json: exports more or less than ./index.d.ts: ${declaresAlone}`],
    },
    {
        rule: 'I-10',
        breaks: 'a statement that runs, in the declarations of the transport library',
        patch: {
            'packages/ssh2-types/index.d.ts': "declare module 'ssh2' {\n    export const Server: unknown;\n}\nconst loaded = 1;\nimport { Server } from 'ssh2';\n",
        },
        says: [
            `packages/ssh2-types/index.d.ts:4: a statement that declares nothing: ${declaresAlone}`,
            `packages/ssh2-types/index.d.ts:5: a statement that declares nothing: ${declaresAlone}`,
        ],
    },
];

export const fixturesI15: readonly Fixture[] = [
    {
        rule: 'I-15',
        breaks: 'a program that reaches into a space',
        patch: { 'app/engine/engine.bin.ts': "import '@spwn/core';\nimport '@spwn/core/machine/machine';\n" },
        says: [`app/engine/engine.bin.ts: imports core/machine/machine/composition.ts, a brick of the space machine: ${spaceAlone}`],
    },
    {
        rule: 'I-15',
        breaks: 'a primitive that reaches the contract of a brick of a space',
        patch: { 'primitives/board/composition.ts': "import type { Place } from '@spwn/core/agent/agent/contract';\n" },
        says: [`primitives/board/composition.ts: imports core/agent/agent/contract/place.ts, a brick of the space agent: ${spaceAlone}`],
    },
    {
        rule: 'I-15',
        breaks: 'a primitive that imports the composed core',
        patch: { 'primitives/board/composition.ts': "import '@spwn/core';\n" },
        says: ['primitives/board/composition.ts: imports core/core.ts: the composed core is a program\'s to import, and no unit below it'],
    },
];

const realAlone = "a shipped program composes the real system, and a proof's files are a proof's alone";

export const fixturesI18: readonly Fixture[] = [
    {
        rule: 'I-18',
        breaks: 'an entry that composes the emulator',
        patch: {
            'app/engine/engine.bin.ts': "import { State } from '@spwn/test/double';\nexport const opened = State;\n",
        },
        says: [
            `app/engine/engine.bin.ts: reaches packages/test/double/src/index.ts, by app/engine/engine.bin.ts: ${realAlone}`,
            `app/engine/engine.bin.ts: reaches packages/test/double/src/state.ts, by packages/test/double/src/index.ts: ${realAlone}`,
        ],
    },
    {
        rule: 'I-18',
        breaks: 'an entry that reaches a fake through a file of its own',
        patch: {
            'app/cli/spwn.bin.ts': "import { chosen } from './infrastructure/outbound/engine/chosen.ts';\nexport const ran = chosen;\n",
            'app/cli/infrastructure/outbound/engine/chosen.ts': "import { fake } from '../../../../../extensions/accounts/specs/fake/fake.ts';\nexport const chosen = fake;\n",
        },
        says: [`app/cli/spwn.bin.ts: reaches extensions/accounts/specs/fake/fake.ts, by app/cli/infrastructure/outbound/engine/chosen.ts: ${realAlone}`],
    },
    {
        rule: 'I-18',
        breaks: "an entry that reaches the setup of its unit's tests",
        patch: {
            'app/engine/engine.bin.ts': "import { ground } from './__tests__/__setup__/ground.ts';\nexport const opened = ground;\n",
            'app/engine/__tests__/__setup__/ground.ts': 'export const ground = 0;\n',
        },
        says: [`app/engine/engine.bin.ts: reaches app/engine/__tests__/__setup__/ground.ts, by app/engine/engine.bin.ts: ${realAlone}`],
    },
    {
        rule: 'I-18',
        breaks: 'an entry that reaches the fixtures of a test',
        patch: {
            'app/cli/spwn.bin.ts': "import { told } from './told.fixtures.ts';\nexport const ran = told;\n",
            'app/cli/told.fixtures.ts': 'export const told = 0;\n',
        },
        says: [`app/cli/spwn.bin.ts: reaches app/cli/told.fixtures.ts, by app/cli/spwn.bin.ts: ${realAlone}`],
    },
];
