import { engineComposition, localAdapter, readsOutside } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

const pure = 'a contract and a domain do no I/O; what needs the world is a gateway of the application, filled by an adapter';

const runs = 'a program is run behind packages/core/engine/system alone';

const network =
    "the network is opened under packages/core/engine/link, by the system's kernel and the face that listen, and by the connector that asks it alone";

const written = 'a file is written behind packages/core/engine/system alone';

const read = 'a file is read behind packages/core/engine/system alone';

const door = 'the native door is loaded by packages/core/engine/system/internal/infrastructure/local alone';

const doorFace = 'packages/core/engine/system/internal/infrastructure/local/door.ts';

const opened = 'it is opened once, and handed as `host.Home`';

const opensHome = 'export const held = system.Folder(home);\n';

const keyed = 'a global of the runtime is reached by a dotted name alone, so that the doors read it';

const aside =
    'a member of the module of files is called where it is named, behind packages/core/engine/system alone, so that the doors read what it does';

const specAdapter = 'packages/primitives/trace/internal/infrastructure/files/files.ts';

const doorIndex = 'packages/core/engine/system/internal/infrastructure/local/index.ts';

const doorPath = '../../../../../../core/engine/system/internal/infrastructure/local';

// value: the ways around the door's rule a read found, each refused: a global reached by a binding or a key, the
// door's own adapter exporting it again, the runtime's other loaders, and the face named by its built file.
const extensionAlone =
    'an extension reaches the runtime through the API alone: no member of Bun or of process, no Worker, and of import.meta the names of its own module';

const extensionDomain = 'packages/extensions/machines/accounts/internal/domain/signin.ts';

// value: what an extension's code reaches of the runtime that no door lists, each refused: a member of Bun the doors
// do not name, the environment, and `import.meta` held whole or read for what is not its module's name.
export const aroundTheApi: readonly Fixture[] = [
    {
        rule: 'I-16',
        breaks: 'an extension that maps a file by a member of Bun no door names',
        patch: { [extensionDomain]: "export const mapped = Bun.mmap('/etc/hosts');\n" },
        says: [`${extensionDomain}: says Bun.mmap: ${extensionAlone}`],
    },
    {
        rule: 'I-16',
        breaks: 'an extension that reads the environment',
        patch: { [extensionDomain]: 'export const home = process.env.HOME;\n' },
        says: [`${extensionDomain}: says process.env: ${extensionAlone}`],
    },
    {
        rule: 'I-16',
        breaks: 'an extension that reaches the native bindings of the runtime',
        patch: { [extensionDomain]: "export const bound = process.binding('fs');\n" },
        says: [`${extensionDomain}: says process.binding: ${extensionAlone}`],
    },
    {
        rule: 'I-16',
        breaks: 'an extension that signals a process',
        patch: { [extensionDomain]: "process.kill(1, 'SIGTERM');\n" },
        says: [`${extensionDomain}: says process.kill: ${extensionAlone}`],
    },
    {
        rule: 'I-16',
        breaks: 'an extension that moves the working folder of the engine',
        patch: { [extensionDomain]: "process.chdir('/');\n" },
        says: [`${extensionDomain}: says process.chdir: ${extensionAlone}`],
    },
    {
        rule: 'I-16',
        breaks: 'an extension that writes a report of the process',
        patch: { [extensionDomain]: "process.report.writeReport('/tmp/r.json');\n" },
        says: [`${extensionDomain}: says process.report: ${extensionAlone}`],
    },
    {
        rule: 'I-16',
        breaks: 'an extension that runs code of its own in a worker',
        patch: { [extensionDomain]: "export const worker = new Worker('data:text/javascript,1');\n" },
        says: [`${extensionDomain}: says Worker: ${extensionAlone}`],
    },
    {
        rule: 'I-16',
        breaks: 'an extension that runs a program through a chain of globalThis',
        patch: { [extensionDomain]: "globalThis.globalThis.Bun.spawn(['id']);\n" },
        says: [`${extensionDomain}: says Bun.spawn: ${extensionAlone}`],
    },
    {
        rule: 'I-16',
        breaks: 'an extension that reads the environment through self and global',
        patch: { [extensionDomain]: 'export const home = self.global.process.env.HOME;\n' },
        says: [`${extensionDomain}: says process.env: ${extensionAlone}`],
    },
    {
        rule: 'I-16',
        breaks: 'a brick that runs a program through a chain of global',
        patch: { 'packages/core/machine/machine/composition.ts': "global.globalThis.Bun.spawn(['true']);\n" },
        says: ["packages/core/machine/machine/composition.ts: says Bun.spawn: a program is run behind packages/core/engine/system alone"],
    },
    {
        rule: 'I-16',
        breaks: 'an extension that holds import.meta as a value',
        patch: { [extensionDomain]: "const m = import.meta;\nexport const fs = m.require('node:fs');\n" },
        says: [`${extensionDomain}: says import.meta as a value: ${extensionAlone}`],
    },
    {
        rule: 'I-16',
        breaks: 'an extension that reads the environment through import.meta',
        patch: { [extensionDomain]: 'export const home = import.meta.env.HOME;\n' },
        says: [`${extensionDomain}: says import.meta.env: ${extensionAlone}`],
    },
];

const unreadDoors: readonly Fixture[] = [
    {
        rule: 'I-16',
        breaks: 'an adapter that loads the door through a destructured process',
        patch: { [specAdapter]: "const { dlopen } = process;\ndlopen({ exports: {} }, 'door.node');\n" },
        says: [`${specAdapter}: says process destructured: ${keyed}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter that loads the door through a key of process',
        patch: { [specAdapter]: "process['dlopen']({ exports: {} }, 'door.node');\n" },
        says: [`${specAdapter}: says process by a key: ${keyed}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter that holds process as a value',
        patch: { [specAdapter]: 'export const held = process;\n' },
        says: [`${specAdapter}: says process as a value: ${keyed}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter that loads the door through globalThis',
        patch: { [specAdapter]: "globalThis.process.dlopen({ exports: {} }, 'door.node');\n" },
        says: [`${specAdapter}: says process.dlopen: ${door}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter that reaches a global through a key of globalThis',
        patch: { [specAdapter]: "export const held = globalThis['Bun'];\n" },
        says: [`${specAdapter}: says globalThis by a key: ${keyed}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter that loads the door through bun:ffi',
        patch: { [specAdapter]: "import { dlopen } from 'bun:ffi';\n" },
        says: [`${specAdapter}: imports bun:ffi: ${door}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter that loads the door through a require it made',
        patch: {
            [specAdapter]: "import { createRequire } from 'node:module';\ncreateRequire(import.meta.url)('./door.node');\n",
        },
        says: [`${specAdapter}: imports node:module: ${door}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter that loads the door through the module of CommonJS',
        patch: { [specAdapter]: "module.require('./door.node');\n" },
        says: [`${specAdapter}: says module.require: ${door}`],
    },
    {
        rule: 'I-16',
        breaks: 'a brick that runs a program through a key of Bun',
        patch: { 'packages/core/machine/machine/composition.ts': "Bun['spawn'](['true']);\n" },
        says: [`packages/core/machine/machine/composition.ts: says Bun by a key: ${keyed}`],
    },
    {
        rule: 'I-16',
        breaks: 'a brick that runs a program through a destructured Bun',
        patch: { 'packages/core/machine/machine/composition.ts': "const { spawn } = Bun;\nspawn(['true']);\n" },
        says: [`packages/core/machine/machine/composition.ts: says Bun destructured: ${keyed}`],
    },
    {
        rule: 'I-16',
        breaks: "an adapter that reaches the door through a re-export of the door's adapter",
        patch: {
            [doorIndex]: "export * from './door.ts';\n",
            [localAdapter]: `import { constants } from '${doorPath}/index.ts';\n`,
        },
        says: [`${localAdapter}: imports ${doorIndex}: ${door}`],
    },
    {
        rule: 'I-16',
        breaks: "an adapter that reaches the door through a binding the door's adapter exports again",
        patch: {
            [doorIndex]: "import { constants } from './door.ts';\nexport { constants };\n",
            [localAdapter]: `import { constants } from '${doorPath}/index.ts';\n`,
        },
        says: [`${localAdapter}: imports ${doorIndex}: ${door}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter that holds a member of the namespace of the files as a value',
        patch: { [localAdapter]: "import * as fs from 'node:fs';\nconst w = fs.writeFileSync;\nw('kept', '');\n" },
        says: [`${localAdapter}: holds writeFileSync: ${aside}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter that holds a member of the default import of the files as a value',
        patch: { [localAdapter]: "import fs from 'node:fs';\nconst r = fs.readFileSync;\nr('kept');\n" },
        says: [`${localAdapter}: holds readFileSync: ${aside}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter that imports the face of the door by the name of its built file',
        patch: { [localAdapter]: `import { constants } from '${doorPath}/door.js';\n` },
        says: [`${localAdapter}: imports ${doorFace}: ${door}`],
    },
];

export const fixturesI06: readonly Fixture[] = [
    {
        rule: 'I-06',
        breaks: 'a domain that reads a file',
        patch: { 'packages/primitives/library/internal/domain/shelf.ts': "import { readFileSync } from 'node:fs';\n" },
        says: [`packages/primitives/library/internal/domain/shelf.ts: imports node:fs: ${pure}`],
    },
    {
        rule: 'I-06',
        breaks: 'the domain of an extension that reads the clock',
        patch: { 'packages/extensions/machines/accounts/internal/domain/signin.ts': 'export const at = Date.now();\n' },
        says: [`packages/extensions/machines/accounts/internal/domain/signin.ts: says Date: ${pure}`],
    },
    {
        rule: 'I-06',
        breaks: 'a contract that opens a socket',
        patch: { 'packages/primitives/library/contract/post.ts': "import { connect } from 'node:net';\n" },
        says: [`packages/primitives/library/contract/post.ts: imports node:net: ${pure}`],
    },
    {
        rule: 'I-06',
        breaks: 'a domain that runs a program through the global of Bun',
        patch: { 'packages/primitives/library/internal/domain/shelf.ts': "export const ran = Bun.spawnSync(['true']);\n" },
        says: [`packages/primitives/library/internal/domain/shelf.ts: says Bun.spawnSync: ${pure}`],
    },
    {
        rule: 'I-06',
        breaks: 'a contract that names a type of the database of Bun',
        patch: { 'packages/primitives/library/contract/post.ts': "import type { Database } from 'bun:sqlite';\n" },
        says: [`packages/primitives/library/contract/post.ts: imports bun:sqlite: ${pure}`],
    },
];

export const fixturesI16: readonly Fixture[] = [
    {
        rule: 'I-16',
        breaks: 'a machine brick that runs a program itself',
        patch: { 'packages/core/machine/machine/composition.ts': "import { spawn } from 'node:child_process';\n" },
        says: [`packages/core/machine/machine/composition.ts: imports node:child_process: ${runs}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter of a primitive that opens the network',
        patch: { 'packages/primitives/library/internal/infrastructure/files/files.ts': "import { connect } from 'node:net';\n" },
        says: [`packages/primitives/library/internal/infrastructure/files/files.ts: imports node:net: ${network}`],
    },
    {
        rule: 'I-16',
        breaks: 'a part of the command line beside its connector that opens the network',
        patch: { 'apps/cli/infrastructure/outbound/data/data.ts': "import 'node:net';\n" },
        says: [`apps/cli/infrastructure/outbound/data/data.ts: imports node:net: ${network}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter of an extension that writes a file',
        patch: { [localAdapter]: "import { writeFileSync } from 'node:fs';\nwriteFileSync('kept', '');\n" },
        says: [`${localAdapter}: says writeFileSync: ${written}`],
    },
    {
        rule: 'I-16',
        breaks: 'a file of the engine beside the one listed as still outside its door, that writes a file',
        patch: { 'apps/engine/log.ts': "import * as files from 'node:fs';\nfiles.writeFileSync('log', '');\n" },
        says: [`apps/engine/log.ts: says writeFileSync: ${written}`],
    },
    {
        rule: 'I-16',
        breaks: 'a brick that opens a database',
        patch: { 'packages/core/machine/machine/composition.ts': "import { Database } from 'bun:sqlite';\n" },
        says: ['packages/core/machine/machine/composition.ts: imports bun:sqlite: the database is opened under packages/core/engine/memory alone'],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter of an extension that reads a file',
        patch: { [localAdapter]: "import { readFileSync } from 'node:fs';\nreadFileSync('kept');\n" },
        says: [`${localAdapter}: says readFileSync: ${read}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter of a primitive that opens a file',
        patch: {
            'packages/primitives/trace/internal/infrastructure/files/files.ts': "import { openSync } from 'node:fs';\nopenSync('spec', 'r');\n",
        },
        says: [`packages/primitives/trace/internal/infrastructure/files/files.ts: says openSync: ${read}`],
    },
    {
        rule: 'I-16',
        breaks: 'a brick that hands the folder of the project as a whole, around the door',
        patch: { 'packages/core/engine/engine/project.ts': "import { opendirSync } from 'node:fs';\nexport const project = opendirSync('.');\n" },
        says: [`packages/core/engine/engine/project.ts: says opendirSync: ${read}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter of a brick that lists the store of the project by a pattern',
        patch: {
            'packages/core/machine/setting/internal/infrastructure/files/plugins.ts':
                "import { globSync } from 'node:fs';\nexport const plugins = globSync('store/machines/plugins/*/entry.yaml');\n",
        },
        says: [`packages/core/machine/setting/internal/infrastructure/files/plugins.ts: says globSync: ${read}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter of an extension that calls the system on a descriptor itself',
        patch: { [localAdapter]: "import { constants } from '../../../../../../core/engine/system/internal/infrastructure/local/door.ts';\n" },
        says: [`${localAdapter}: imports ${doorFace}: ${door}`],
    },
    {
        rule: 'I-16',
        breaks: 'a brick that imports the calls of the system',
        patch: {
            'packages/core/machine/machine/composition.ts':
                "export const door = await import('../../../../.artifacts/door/linux-arm64.door', { with: { type: 'file' } });\n",
        },
        says: [`packages/core/machine/machine/composition.ts: imports .artifacts/door/linux-arm64.door: ${door}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter of a primitive that imports syscall',
        patch: { 'packages/primitives/trace/internal/infrastructure/files/files.ts': "process.dlopen({ exports: {} }, 'door.node');\n" },
        says: [`packages/primitives/trace/internal/infrastructure/files/files.ts: says process.dlopen: ${door}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter of a primitive that opens a file below a folder of its own',
        patch: { 'packages/primitives/trace/internal/infrastructure/files/files.ts': "export const spec = Bun.file('spec');\n" },
        says: [`packages/primitives/trace/internal/infrastructure/files/files.ts: says Bun.file: ${read}`],
    },
    {
        rule: 'I-16',
        breaks: 'a file of the storage extension beside the one listed as still reading outside its door, that reads a file',
        patch: { 'packages/extensions/machines/storage/internal/infrastructure/local/size.ts': "import { statSync } from 'node:fs';\nstatSync('.');\n" },
        says: [`packages/extensions/machines/storage/internal/infrastructure/local/size.ts: says statSync: ${read}`],
    },
    {
        rule: 'I-16',
        breaks: 'the file listed as still reading outside its door, that reads no file',
        patch: { [readsOutside]: 'export const kept = 0;\n' },
        says: [`${readsOutside}: listed as still reading outside its door, and reads no file: its line leaves the list`],
    },
    {
        rule: 'I-16',
        breaks: 'the file listed as still reading outside its door, that writes a file',
        patch: {
            [readsOutside]:
                "import { readdir, rm } from 'node:fs/promises';\nexport const kept = async (folder: string) => (await readdir(folder)).length;\nawait rm('kept');\n",
        },
        says: [`${readsOutside}: says rm: ${written}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter of a brick that looks at a file by its path',
        patch: {
            'packages/core/engine/engine/internal/infrastructure/files/stat.ts': "import { lstatSync } from 'node:fs';\nlstatSync('.spwn');\n",
        },
        says: [`packages/core/engine/engine/internal/infrastructure/files/stat.ts: says lstatSync: ${read}`],
    },
    {
        rule: 'I-16',
        breaks: 'a brick of the system beside its kernel that opens the network',
        patch: { 'packages/core/engine/system/internal/application/dial.ts': "Bun.connect({ socket: { data: () => undefined }, unix: 'engine.sock' });\n" },
        says: [`packages/core/engine/system/internal/application/dial.ts: says Bun.connect: ${network}`],
    },
    {
        rule: 'I-16',
        breaks: 'a face that serves through Bun outside the one that listens',
        patch: { 'apps/cli/presentation/serve.ts': 'Bun.serve({ fetch: () => new Response() });\n' },
        says: [`apps/cli/presentation/serve.ts: says Bun.serve: ${network}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter that writes a file through Bun',
        patch: { [specAdapter]: "await Bun.write('kept', '');\n" },
        says: [`${specAdapter}: says Bun.write: ${written}`],
    },
    {
        rule: 'I-16',
        breaks: 'a brick that runs a program through Bun',
        patch: { 'packages/core/machine/machine/composition.ts': "Bun.spawnSync(['true']);\n" },
        says: [`packages/core/machine/machine/composition.ts: says Bun.spawnSync: ${runs}`],
    },
    {
        rule: 'I-16',
        breaks: "the system brick's composition that imports the face of the door",
        patch: { 'packages/core/engine/system/composition.ts': "import { constants } from './internal/infrastructure/local/door.ts';\n" },
        says: [`packages/core/engine/system/composition.ts: imports ${doorFace}: ${door}`],
    },
    ...unreadDoors,
    ...aroundTheApi,
];

export const fixturesI17: readonly Fixture[] = [
    {
        rule: 'I-17',
        breaks: 'a second door opened on the home beside the one handed as its owner',
        patch: {
            'packages/core/engine/engine/composition.ts': `${engineComposition}${opensHome}export const files = () => system.Folder(home);\n`,
        },
        says: [
            `the home is opened in 2 places, packages/core/engine/engine/composition.ts, packages/core/engine/engine/composition.ts: ${opened}`,
        ],
    },
    {
        rule: 'I-17',
        breaks: 'the file that names the machine bricks opens the home again for one',
        patch: { 'packages/core/engine/engine/home.ts': opensHome, 'packages/core/core.ts': 'export const files = system.Folder(home);\n' },
        says: [`the home is opened in 2 places, packages/core/engine/engine/home.ts, packages/core/core.ts: ${opened}`],
    },
    {
        rule: 'I-17',
        breaks: 'an adapter of an extension that opens the home itself',
        patch: { 'packages/core/engine/engine/home.ts': opensHome, [localAdapter]: 'export const files = system.Folder(home);\n' },
        says: [`the home is opened in 2 places, packages/core/engine/engine/home.ts, ${localAdapter}: ${opened}`],
    },
];
