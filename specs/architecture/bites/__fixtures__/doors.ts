import { engineComposition, localAdapter } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

const pure = 'a contract and a domain do no I/O; what needs the world is a gateway of the application, filled by an adapter';

const runs = 'a program is run behind core/engine/system alone';

const network =
    'the network is opened under core/engine/link, by the face that listens and by the connector that asks it alone';

const written = 'a file is written behind core/engine/system alone';

const read = 'a file is read behind core/engine/system alone';

const door = 'the native door is loaded by core/engine/system/internal/infrastructure/local alone';

const doorFace = 'core/engine/system/internal/infrastructure/local/door.ts';

const opened = 'it is opened once, and handed as `host.Home`';

const opensHome = 'export const held = system.Folder(home);\n';

export const fixturesI06: readonly Fixture[] = [
    {
        rule: 'I-06',
        breaks: 'a domain that reads a file',
        patch: { 'primitives/board/internal/domain/board.ts': "import { readFileSync } from 'node:fs';\n" },
        says: [`primitives/board/internal/domain/board.ts: imports node:fs: ${pure}`],
    },
    {
        rule: 'I-06',
        breaks: 'the domain of an extension that reads the clock',
        patch: { 'extensions/accounts/internal/domain/signin.ts': 'export const at = Date.now();\n' },
        says: [`extensions/accounts/internal/domain/signin.ts: says Date: ${pure}`],
    },
    {
        rule: 'I-06',
        breaks: 'a contract that opens a socket',
        patch: { 'primitives/board/contract/post.ts': "import { connect } from 'node:net';\n" },
        says: [`primitives/board/contract/post.ts: imports node:net: ${pure}`],
    },
    {
        rule: 'I-06',
        breaks: 'a domain that runs a program through the global of Bun',
        patch: { 'primitives/board/internal/domain/board.ts': "export const ran = Bun.spawnSync(['true']);\n" },
        says: [`primitives/board/internal/domain/board.ts: says Bun.spawnSync: ${pure}`],
    },
    {
        rule: 'I-06',
        breaks: 'a contract that names a type of the database of Bun',
        patch: { 'primitives/board/contract/post.ts': "import type { Database } from 'bun:sqlite';\n" },
        says: [`primitives/board/contract/post.ts: imports bun:sqlite: ${pure}`],
    },
];

export const fixturesI16: readonly Fixture[] = [
    {
        rule: 'I-16',
        breaks: 'a brick of a space that runs a program itself',
        patch: { 'core/machine/machine/composition.ts': "import { spawn } from 'node:child_process';\n" },
        says: [`core/machine/machine/composition.ts: imports node:child_process: ${runs}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter of a primitive that opens the network',
        patch: { 'primitives/board/internal/infrastructure/files/files.ts': "import { connect } from 'node:net';\n" },
        says: [`primitives/board/internal/infrastructure/files/files.ts: imports node:net: ${network}`],
    },
    {
        rule: 'I-16',
        breaks: 'a part of the command line beside its connector that opens the network',
        patch: { 'app/cli/infrastructure/outbound/data/data.ts': "import 'node:net';\n" },
        says: [`app/cli/infrastructure/outbound/data/data.ts: imports node:net: ${network}`],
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
        patch: { 'app/engine/log.ts': "import * as files from 'node:fs';\nfiles.writeFileSync('log', '');\n" },
        says: [`app/engine/log.ts: says writeFileSync: ${written}`],
    },
    {
        rule: 'I-16',
        breaks: 'a brick that opens a database',
        patch: { 'core/machine/machine/composition.ts': "import { Database } from 'bun:sqlite';\n" },
        says: ['core/machine/machine/composition.ts: imports bun:sqlite: the database is opened under core/engine/memory alone'],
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
            'primitives/spec/internal/infrastructure/files/files.ts': "import { openSync } from 'node:fs';\nopenSync('spec', 'r');\n",
        },
        says: [`primitives/spec/internal/infrastructure/files/files.ts: says openSync: ${read}`],
    },
    {
        rule: 'I-16',
        breaks: 'a brick that hands the folder of the project as a whole, around the door',
        patch: { 'core/engine/engine/project.ts': "import { opendirSync } from 'node:fs';\nexport const project = opendirSync('.');\n" },
        says: [`core/engine/engine/project.ts: says opendirSync: ${read}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter of a brick that lists the store of the project by a pattern',
        patch: {
            'core/machine/setting/internal/infrastructure/files/plugins.ts':
                "import { globSync } from 'node:fs';\nexport const plugins = globSync('store/plugins/*/entry.yaml');\n",
        },
        says: [`core/machine/setting/internal/infrastructure/files/plugins.ts: says globSync: ${read}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter of an extension that calls the system on a descriptor itself',
        patch: { [localAdapter]: "import { constants } from '../../../../../core/engine/system/internal/infrastructure/local/door.ts';\n" },
        says: [`${localAdapter}: imports ${doorFace}: ${door}`],
    },
    {
        rule: 'I-16',
        breaks: 'a brick that imports the calls of the system',
        patch: {
            'core/machine/machine/composition.ts':
                "export const door = await import('../../../.artifacts/door/linux-arm64.door', { with: { type: 'file' } });\n",
        },
        says: [`core/machine/machine/composition.ts: imports .artifacts/door/linux-arm64.door: ${door}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter of a primitive that imports syscall',
        patch: { 'primitives/spec/internal/infrastructure/files/files.ts': "process.dlopen({ exports: {} }, 'door.node');\n" },
        says: [`primitives/spec/internal/infrastructure/files/files.ts: says process.dlopen: ${door}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter of a primitive that opens a file below a folder of its own',
        patch: { 'primitives/spec/internal/infrastructure/files/files.ts': "export const spec = Bun.file('spec');\n" },
        says: [`primitives/spec/internal/infrastructure/files/files.ts: says Bun.file: ${read}`],
    },
    {
        rule: 'I-16',
        breaks: 'a file of the storage extension beside the one listed as still reading outside its door, that reads a file',
        patch: { 'extensions/storage/internal/infrastructure/local/size.ts': "import { statSync } from 'node:fs';\nstatSync('.');\n" },
        says: [`extensions/storage/internal/infrastructure/local/size.ts: says statSync: ${read}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter of a brick that looks at a file by its path',
        patch: {
            'core/engine/engine/internal/infrastructure/files/stat.ts': "import { lstatSync } from 'node:fs';\nlstatSync('.spwn');\n",
        },
        says: [`core/engine/engine/internal/infrastructure/files/stat.ts: says lstatSync: ${read}`],
    },
    {
        rule: 'I-16',
        breaks: 'a face that serves through Bun outside the one that listens',
        patch: { 'app/cli/presentation/serve.ts': 'Bun.serve({ fetch: () => new Response() });\n' },
        says: [`app/cli/presentation/serve.ts: says Bun.serve: ${network}`],
    },
    {
        rule: 'I-16',
        breaks: 'an adapter that writes a file through Bun',
        patch: { [localAdapter]: "await Bun.write('kept', '');\n" },
        says: [`${localAdapter}: says Bun.write: ${written}`],
    },
    {
        rule: 'I-16',
        breaks: 'a brick that runs a program through Bun',
        patch: { 'core/machine/machine/composition.ts': "Bun.spawnSync(['true']);\n" },
        says: [`core/machine/machine/composition.ts: says Bun.spawnSync: ${runs}`],
    },
    {
        rule: 'I-16',
        breaks: "the system brick's composition that imports the face of the door",
        patch: { 'core/engine/system/composition.ts': "import { constants } from './internal/infrastructure/local/door.ts';\n" },
        says: [`core/engine/system/composition.ts: imports ${doorFace}: ${door}`],
    },
];

export const fixturesI17: readonly Fixture[] = [
    {
        rule: 'I-17',
        breaks: 'a second door opened on the home beside the one handed as its owner',
        patch: {
            'core/engine/engine/composition.ts': `${engineComposition}${opensHome}export const files = () => system.Folder(home);\n`,
        },
        says: [
            `the home is opened in 2 places, core/engine/engine/composition.ts, core/engine/engine/composition.ts: ${opened}`,
        ],
    },
    {
        rule: 'I-17',
        breaks: 'the file that names the bricks of the spaces opens the home again for a space',
        patch: { 'core/engine/engine/home.ts': opensHome, 'core/core.ts': 'export const files = system.Folder(home);\n' },
        says: [`the home is opened in 2 places, core/engine/engine/home.ts, core/core.ts: ${opened}`],
    },
    {
        rule: 'I-17',
        breaks: 'an adapter of an extension that opens the home itself',
        patch: { 'core/engine/engine/home.ts': opensHome, [localAdapter]: 'export const files = system.Folder(home);\n' },
        says: [`the home is opened in 2 places, core/engine/engine/home.ts, ${localAdapter}: ${opened}`],
    },
];
