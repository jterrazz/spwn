import { createHash } from 'node:crypto';

import { brick, coreExports, localAdapter, manifest, member, primitivesExports, sound, workspace, zone } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

const patchFile = 'specs/adapters/ssh2/ssh2@1.17.0.patch';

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
    'an extension imports the two faces of the API (packages/core/extension/index.ts, packages/core/extension/display.ts) and itself';

const reachesHost = 'an extension reaches the host in internal/infrastructure/ alone, under the grant host-files';

const hostAlone = 'host-files reaches node:fs, node:fs/promises, node:path, node:os alone';

const notListed = 'a library the skeleton does not list for it';

const declaredExports = { '.': { types: './index.d.ts' } };

const declaresAlone =
    '@types/ssh2 holds declarations alone: no code, unpublished, and nothing a consumer installs beside it';

const unread = 'an import names its module in a literal, so that the graph reads it';

const zoneAlone = 'only `packages/core/core.ts` names its bricks';

// value: the program's declaration, needing beside the rest the trace brick, whose workspace package is its `package/`.
const traceNeeded = (sound()['apps/program.yaml'] ?? '').replace('packages/primitives/library]', 'packages/primitives/library, packages/primitives/trace]');

// value: the program reaching the trace brick through `package/contract/`, the one door of a brick whose workspace
// value: package is its `package/` folder, which that package exports.
export const packageDoor = {
    'apps/program.yaml': traceNeeded,
    'apps/desktop/src/window.ts': "import { check } from '@spwn/trace/contract';\n",
    'packages/primitives/trace/package/package.json': member('@spwn/trace', {
        exports: { '.': './src/index.ts', './contract': './contract/check.ts' },
    }),
    'packages/primitives/trace/package/contract/check.ts': "export { check } from '../src/index.ts';\n",
};

export const fixturesI04: readonly Fixture[] = [
    {
        rule: 'I-04',
        breaks: 'a product that imports the test adapters of a neighbour it needs',
        patch: {
            'packages/core/machine/setup/internal/application/place.ts':
                "import '../../../machine/__tests__/machine/adapter.ts';\n",
            'packages/core/machine/machine/__tests__/machine/adapter.ts': 'export const guest = 1;\n',
        },
        says: [
            `packages/core/machine/setup/internal/application/place.ts: imports packages/core/machine/machine/__tests__/machine/adapter.ts: ${contractAlone}`,
        ],
    },
    {
        rule: 'I-04',
        breaks: "a brick that imports a neighbour's internal",
        patch: {
            'packages/core/machine/setup/internal/application/place.ts':
                "import '../../../machine/internal/application/place.ts';\n",
        },
        says: [
            `packages/core/machine/setup/internal/application/place.ts: imports packages/core/machine/machine/internal/application/place.ts: ${contractAlone}`,
        ],
    },
    {
        rule: 'I-04',
        breaks: 'an import the declaration does not need',
        patch: { 'packages/core/machine/setup/brick.yaml': brick('setup', 'living', 'needs: [packages/core/kernel/call]\n') },
        says: ['packages/core/machine/setup/internal/application/place.ts: imports packages/core/machine/machine, which packages/core/machine/setup/brick.yaml does not need'],
    },
    {
        rule: 'I-04',
        breaks: 'a brick that links another brick whole',
        patch: { 'packages/core/machine/setting/composition.ts': "import '../machine/composition.ts';\n" },
        says: [
            'packages/core/machine/setting/composition.ts: imports the composition root of packages/core/machine/machine, which a program or the brick that composes its zone alone lists: a brick reaches another through its contract',
        ],
    },
    {
        rule: 'I-04',
        breaks: "a zone that exports a brick's internal",
        patch: {
            'packages/core/package.json': member('@spwn/core', {
                exports: { ...coreExports, './machine/setup': './machine/setup/internal/application/place.ts' },
            }),
        },
        says: [`packages/core/package.json: exports ./machine/setup/internal/application/place.ts: ${exportsAlone}`],
    },
    {
        rule: 'I-04',
        breaks: 'a zone of effects that exports an effect around the list that names it, and not the list',
        patch: {
            'pnpm-workspace.yaml': `${workspace}    - 'store'\n`,
            'store/package.json': member('@spwn/store', {
                exports: { '.': './store.ts', './effect': './machines/plugins/timezone/effect.ts' },
            }),
            'store/machines/plugins/timezone/effect.ts': 'export const effect = 1;\n',
            'store/store.ts': "export { effect } from './machines/plugins/timezone/effect.ts';\n",
        },
        says: [`store/package.json: exports ./machines/plugins/timezone/effect.ts: ${exportsAlone}`],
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
            'packages/primitives/zone.yaml': zone('packages/primitives', 'imports: [packages/core/kernel]\n', 'standalone: true\n', "effects: {purpose: 'It is an effect.'}\n"),
            'packages/primitives/package.json': member('@spwn/primitives', {
                exports: { './library': './library/composition.ts', './library/contract': './library/contract/post.ts', './store': './store.ts' },
            }),
            'packages/primitives/store.ts': 'export const effects = 1;\n',
        },
        says: [`packages/primitives/package.json: exports ./store.ts: ${exportsAlone}`],
    },
    {
        rule: 'I-04',
        breaks: 'a product file of the store that imports the proofs of another member',
        patch: {
            'pnpm-workspace.yaml': `${workspace}    - 'store'\n`,
            'packages/core/package.json': member('@spwn/core', {
                exports: { ...coreExports, './plugin/effecttest': './plugin/__tests__/effecttest/proof/effecttest.ts' },
            }),
            'packages/core/plugin/__tests__/effecttest/proof/effecttest.ts': 'export const proves = 1;\n',
            'store/package.json': member('@spwn/store', { exports: { '.': './store.ts' } }),
            'store/store.ts': "import '@spwn/core/plugin/effecttest';\n",
        },
        says: [
            'store/store.ts: imports packages/core/plugin/__tests__/effecttest/proof/effecttest.ts, under the specs of packages/core: a file of a product never reaches the proofs of another member',
        ],
    },
    {
        rule: 'I-04',
        breaks: 'a zone that exports, through a pattern, what is behind a contract',
        patch: { 'packages/core/package.json': member('@spwn/core', { exports: { ...coreExports, './machine/*': './machine/*.ts' } }) },
        says: [
            `packages/core/package.json: exports ./machine/setting/internal/application/set.ts: ${exportsAlone}`,
            `packages/core/package.json: exports ./machine/setup/internal/application/place.ts: ${exportsAlone}`,
        ],
    },
    {
        rule: 'I-04',
        breaks: 'an import that leaves its member by its path',
        patch: { 'packages/extensions/machines/accounts/contract/list.ts': "import type { Api } from '../../../../core/extension/extension.ts';\n" },
        says: [
            'packages/extensions/machines/accounts/contract/list.ts: imports packages/core/extension/extension.ts by its path, out of packages/extensions: another member is reached by its package',
        ],
    },
    {
        rule: 'I-04',
        breaks: 'an import of what the package of a zone does not export',
        patch: { 'packages/primitives/library/contract/post.ts': "import type { Call } from '@spwn/core/kernel/call/internal';\n" },
        says: ['packages/primitives/library/contract/post.ts: imports @spwn/core/kernel/call/internal, which @spwn/core does not export'],
    },
    {
        rule: 'I-04',
        breaks: "a program that imports a brick's package around its package/contract/",
        patch: { 'apps/program.yaml': traceNeeded, 'apps/desktop/src/window.ts': "import { check } from '@spwn/trace';\n" },
        says: [`apps/desktop/src/window.ts: imports packages/primitives/trace/package/src/index.ts: ${contractAlone}`],
    },
];

export const fixturesI05: readonly Fixture[] = [
    {
        rule: 'I-05',
        breaks: 'code of an extension outside every layer',
        patch: { 'packages/extensions/machines/accounts/store/x.ts': 'export const x = 1;\n' },
        says: ['packages/extensions/machines/accounts/store/x.ts: in no layer of the brick'],
    },
    {
        rule: 'I-05',
        breaks: 'a test of a folder that is no layer',
        patch: { 'packages/primitives/library/helpers/__tests__/x.test.ts': "import '../../composition.ts';\n" },
        says: ['packages/primitives/library/helpers/__tests__/x.test.ts: in no layer of the brick'],
    },
];

export const fixturesI07: readonly Fixture[] = [
    {
        rule: 'I-07',
        breaks: 'an application that speaks the machinery of the kernel',
        patch: {
            'packages/primitives/library/brick.yaml': brick('library', 'living', 'needs: [packages/core/kernel/call, packages/core/kernel/command]\n'),
            'packages/primitives/library/internal/application/shelf.ts': "import { command } from '@spwn/core/kernel/command';\n",
        },
        says: [
            'packages/primitives/library/internal/application/shelf.ts: imports packages/core/kernel/command, machinery of core: a contract, a domain and an application speak its vocabulary alone',
        ],
    },
];

export const fixturesI09: readonly Fixture[] = [
    {
        rule: 'I-09',
        breaks: 'an extension that imports a brick of the core',
        patch: { 'packages/extensions/machines/accounts/internal/application/signins.ts': "import type { List } from '@spwn/core/machine/machine/contract';\n" },
        says: [`packages/extensions/machines/accounts/internal/application/signins.ts: imports @spwn/core/machine/machine/contract: ${theApi}`],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that imports another',
        patch: { 'packages/extensions/machines/storage/extension.ts': "import type { List } from '../accounts/contract/list.ts';\n" },
        says: ['packages/extensions/machines/storage/extension.ts: imports packages/extensions/machines/accounts/contract/list.ts: an extension never imports another'],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that imports the kernel',
        patch: { 'packages/extensions/machines/accounts/contract/list.ts': "import type { Call } from '@spwn/core/kernel/call';\n" },
        says: [`packages/extensions/machines/accounts/contract/list.ts: imports @spwn/core/kernel/call: ${theApi}`],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that imports how the core hosts it',
        patch: { 'packages/extensions/machines/accounts/extension.ts': "import { host } from '@spwn/core/engine/host';\n" },
        says: [`packages/extensions/machines/accounts/extension.ts: imports @spwn/core/engine/host: ${theApi}`],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that imports a library',
        patch: { 'packages/extensions/machines/accounts/internal/domain/signin.ts': "import { parse } from 'yaml';\n" },
        says: [`packages/extensions/machines/accounts/internal/domain/signin.ts: imports yaml: ${theApi}`],
    },
    {
        rule: 'I-09',
        breaks: 'code of an extension that is no proof and imports the suite',
        patch: { 'packages/extensions/machines/accounts/extension.ts': "import '@spwn/core/engine/extensiontest';\n" },
        says: [`packages/extensions/machines/accounts/extension.ts: imports @spwn/core/engine/extensiontest: ${theApi}`],
    },
    {
        rule: 'I-09',
        breaks: 'code of an extension that is no proof and imports the emulator',
        patch: { 'packages/extensions/machines/accounts/extension.ts': "import '@spwn/test/double';\n" },
        says: [`packages/extensions/machines/accounts/extension.ts: imports @spwn/test/double: ${theApi}`],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that loads another by a dynamic import',
        patch: { 'packages/extensions/machines/accounts/extension.ts': "export const other = await import('@spwn/extensions/storage');\n" },
        says: ['packages/extensions/machines/accounts/extension.ts: imports packages/extensions/machines/storage/extension.ts: an extension never imports another'],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that re-exports another',
        patch: { 'packages/extensions/machines/accounts/contract/list.ts': "export type { Api } from '../../storage/extension.ts';\n" },
        says: ['packages/extensions/machines/accounts/contract/list.ts: imports packages/extensions/machines/storage/extension.ts: an extension never imports another'],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that requires another',
        patch: { 'packages/extensions/machines/accounts/contract/list.ts': "export const other = require('../../storage/extension.ts');\n" },
        says: ['packages/extensions/machines/accounts/contract/list.ts: imports packages/extensions/machines/storage/extension.ts: an extension never imports another'],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that imports a file of the API behind its faces',
        patch: {
            'packages/core/package.json': member('@spwn/core', {
                exports: { ...coreExports, './extension/strict': './extension/strict.ts' },
            }),
            'packages/extensions/machines/accounts/internal/application/signins.ts': "import { strict } from '@spwn/core/extension/strict';\n",
        },
        says: [`packages/extensions/machines/accounts/internal/application/signins.ts: imports @spwn/core/extension/strict: ${theApi}`],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that reaches the host outside its adapters',
        patch: { 'packages/extensions/machines/accounts/internal/domain/signin.ts': "import { join } from 'node:path';\n" },
        says: [`packages/extensions/machines/accounts/internal/domain/signin.ts: imports node:path: ${reachesHost}`],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that reaches Bun from its composition',
        patch: { 'packages/extensions/machines/storage/extension.ts': "import { Database } from 'bun:sqlite';\n" },
        says: [`packages/extensions/machines/storage/extension.ts: imports bun:sqlite: ${reachesHost}`],
    },
    {
        rule: 'I-09',
        breaks: 'an adapter of an extension whose owner granted no host-files',
        patch: { 'packages/extensions/machines/example/internal/infrastructure/disk/disk.ts': "import { statfs } from 'node:fs';\n" },
        says: [
            `packages/extensions/machines/example/internal/infrastructure/disk/disk.ts: imports node:fs, and packages/extensions/machines/example/extension.yaml grants no host-files: ${reachesHost}`,
        ],
    },
    {
        rule: 'I-09',
        breaks: 'an adapter of an extension whose grant of host-files was taken away',
        patch: { 'packages/extensions/machines/accounts/extension.yaml': manifest('accounts') },
        says: [
            `packages/extensions/machines/accounts/internal/infrastructure/local/local.ts: imports node:fs, and packages/extensions/machines/accounts/extension.yaml grants no host-files: ${reachesHost}`,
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
            'packages/extensions/machines/accounts/internal/application/signins.ts': "import '../../__tests__/accounts.test.ts';\n",
        },
        says: [
            "packages/extensions/machines/accounts/internal/application/signins.ts: imports packages/extensions/machines/accounts/__tests__/accounts.test.ts: an extension's code never imports a proof of its own, which reaches what its code may not",
        ],
    },
    {
        rule: 'I-09',
        breaks: "an extension's code that imports its own specs, which reach the emulator",
        patch: { 'packages/extensions/machines/accounts/extension.ts': "import { fake } from './specs/fake/fake.ts';\n" },
        says: [
            "packages/extensions/machines/accounts/extension.ts: imports packages/extensions/machines/accounts/specs/fake/fake.ts: an extension's code never imports a proof of its own, which reaches what its code may not",
        ],
    },
    {
        rule: 'I-09',
        breaks: "an extension that loads the host by Bun's import.meta.require",
        patch: { 'packages/extensions/machines/accounts/internal/domain/signin.ts': "export const fs = import.meta.require('node:fs');\n" },
        says: [`packages/extensions/machines/accounts/internal/domain/signin.ts: imports node:fs: ${reachesHost}`],
    },
    {
        rule: 'I-09',
        breaks: "an extension that loads the host by the runtime's process.getBuiltinModule",
        patch: { 'packages/extensions/machines/accounts/internal/domain/signin.ts': "export const fs = process.getBuiltinModule('fs');\n" },
        says: [`packages/extensions/machines/accounts/internal/domain/signin.ts: imports fs: ${reachesHost}`],
    },
    {
        rule: 'I-09',
        breaks: "an extension that loads the host by the runtime's process read through a chain of the global object",
        patch: {
            'packages/extensions/machines/accounts/internal/domain/signin.ts': "export const fs = global.globalThis.self.process.getBuiltinModule('fs');\n",
        },
        says: [`packages/extensions/machines/accounts/internal/domain/signin.ts: imports fs: ${reachesHost}`],
    },
    {
        rule: 'I-09',
        breaks: 'an extension that names another in a type',
        patch: { 'packages/extensions/machines/accounts/contract/list.ts': "export type Other = typeof import('../../storage/extension.ts');\n" },
        says: ['packages/extensions/machines/accounts/contract/list.ts: imports packages/extensions/machines/storage/extension.ts: an extension never imports another'],
    },
];

export const fixturesI10: readonly Fixture[] = [
    {
        rule: 'I-10',
        breaks: 'a window importing design directly and bypassing the component adapter',
        patch: { 'apps/desktop/src/window.ts': "import { Button } from '@jterrazz/design';\n" },
        says: ['apps/desktop/src/window.ts: imports @jterrazz/design, a library the skeleton does not list for it'],
    },
    {
        rule: 'I-10',
        breaks: 'an import of what is replaced',
        patch: { 'packages/core/kernel/call/call.ts': "import '../../../../outside/machines/x.ts';\n" },
        says: ['packages/core/kernel/call/call.ts: imports outside/machines/x.ts, which is not the skeleton'],
    },
    {
        rule: 'I-10',
        breaks: 'a file beside the one bridge that imports what is replaced',
        patch: { 'apps/desktop/src/infrastructure/outbound/engine.ts': "import '../../../../../outside/machines/x.ts';\n" },
        says: ['apps/desktop/src/infrastructure/outbound/engine.ts: imports outside/machines/x.ts, which is not the skeleton'],
    },
    {
        rule: 'I-10',
        breaks: 'an import of a package outside every zone',
        patch: { 'packages/core/kernel/call/call.ts': "import '../../../../packages/world/index.ts';\n" },
        says: ['packages/core/kernel/call/call.ts: imports packages/world/index.ts, which is not the skeleton'],
    },
    {
        rule: 'I-10',
        breaks: 'a library the skeleton does not list',
        patch: { 'packages/core/kernel/call/call.ts': "import { Command } from 'commander';\n" },
        says: [`packages/core/kernel/call/call.ts: imports commander, ${notListed}`],
    },
    {
        rule: 'I-10',
        breaks: 'a listed library in a place that may not import it',
        patch: { 'packages/core/kernel/call/call.ts': "import { useState } from 'react';\n" },
        says: [`packages/core/kernel/call/call.ts: imports react, ${notListed}`],
    },
    {
        rule: 'I-10',
        breaks: 'the transport library imported by the link brick outside the folder of its transport',
        patch: {
            'packages/core/engine/link/internal/application/gateway/transport.ts':
                "import type { Server } from 'ssh2';\n",
        },
        says: [`packages/core/engine/link/internal/application/gateway/transport.ts: imports ssh2, ${notListed}`],
    },
    {
        rule: 'I-10',
        breaks: 'the transport library imported by another brick',
        patch: { 'packages/core/engine/host/host.ts': "import { Client } from 'ssh2';\n" },
        says: [`packages/core/engine/host/host.ts: imports ssh2, ${notListed}`],
    },
    {
        rule: 'I-10',
        breaks: 'a part of the command line beside the adapter that reads its messages, that imports the reader',
        patch: { 'apps/cli/presentation/ui/table.ts': "import { parse } from 'yaml';\n" },
        says: [`apps/cli/presentation/ui/table.ts: imports yaml, ${notListed}`],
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
            'packages/primitives/package.json': primitivesExports.replace('"private": true,', '"private": true,\n    "dependencies": { "commander": "1.0.0" },'),
        },
        says: ['packages/primitives/package.json: depends on commander: the workspace requires the listed libraries alone, and replaces none'],
    },
    {
        rule: 'I-10',
        breaks: 'an import whose module is a value',
        patch: { 'packages/core/kernel/call/call.ts': "const name = 'x';\nexport const loaded = await import(name);\n" },
        says: [`packages/core/kernel/call/call.ts: imports by import(name): ${unread}`],
    },
    {
        rule: 'I-10',
        breaks: 'a require whose module is a value',
        patch: { 'packages/core/kernel/call/call.ts': "const name = 'x';\nexport const loaded = require(name);\n" },
        says: [`packages/core/kernel/call/call.ts: imports by require(name): ${unread}`],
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
        breaks: 'a program that reaches into the machine zone',
        patch: { 'apps/engine/engine.bin.ts': "import '@spwn/core';\nimport '@spwn/core/machine/machine';\n" },
        says: [`apps/engine/engine.bin.ts: imports packages/core/machine/machine/composition.ts, a brick of the machine zone: ${zoneAlone}`],
    },
    {
        rule: 'I-15',
        breaks: 'a primitive that reaches the contract of a machine brick',
        patch: { 'packages/primitives/library/composition.ts': "import type { Place } from '@spwn/core/machine/setup/contract';\n" },
        says: [`packages/primitives/library/composition.ts: imports packages/core/machine/setup/contract/place.ts, a brick of the machine zone: ${zoneAlone}`],
    },
    {
        rule: 'I-15',
        breaks: 'a primitive that imports the composed core',
        patch: { 'packages/primitives/library/composition.ts': "import '@spwn/core';\n" },
        says: ['packages/primitives/library/composition.ts: imports packages/core/core.ts: the composed core is a program\'s to import, and no unit below it'],
    },
];

const realAlone = "a shipped program composes the real system, and a proof's files are a proof's alone";

export const fixturesI18: readonly Fixture[] = [
    {
        rule: 'I-18',
        breaks: 'an entry that composes the emulator',
        patch: {
            'apps/engine/engine.bin.ts': "import { State } from '@spwn/test/double';\nexport const opened = State;\n",
        },
        says: [
            `apps/engine/engine.bin.ts: reaches packages/test/double/src/index.ts, by apps/engine/engine.bin.ts: ${realAlone}`,
            `apps/engine/engine.bin.ts: reaches packages/test/double/src/state.ts, by packages/test/double/src/index.ts: ${realAlone}`,
        ],
    },
    {
        rule: 'I-18',
        breaks: 'an entry that reaches a fake through a file of its own',
        patch: {
            'apps/cli/spwn.bin.ts': "import { chosen } from './infrastructure/outbound/engine/chosen.ts';\nexport const ran = chosen;\n",
            'apps/cli/infrastructure/outbound/engine/chosen.ts': "import { fake } from '../../../../../packages/extensions/machines/accounts/specs/fake/fake.ts';\nexport const chosen = fake;\n",
        },
        says: [`apps/cli/spwn.bin.ts: reaches packages/extensions/machines/accounts/specs/fake/fake.ts, by apps/cli/infrastructure/outbound/engine/chosen.ts: ${realAlone}`],
    },
    {
        rule: 'I-18',
        breaks: "an entry that reaches the setup of its unit's tests",
        patch: {
            'apps/engine/engine.bin.ts': "import { ground } from './__tests__/support/ground.ts';\nexport const opened = ground;\n",
            'apps/engine/__tests__/support/ground.ts': 'export const ground = 0;\n',
        },
        says: [`apps/engine/engine.bin.ts: reaches apps/engine/__tests__/support/ground.ts, by apps/engine/engine.bin.ts: ${realAlone}`],
    },
    {
        rule: 'I-18',
        breaks: 'an entry that reaches the fixtures of a test',
        patch: {
            'apps/cli/spwn.bin.ts': "import { told } from './told.fixtures.ts';\nexport const ran = told;\n",
            'apps/cli/told.fixtures.ts': 'export const told = 0;\n',
        },
        says: [`apps/cli/spwn.bin.ts: reaches apps/cli/told.fixtures.ts, by apps/cli/spwn.bin.ts: ${realAlone}`],
    },
];
