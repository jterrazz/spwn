import type { Fixture } from '../../__setup__/bites.ts';

const dropped =
    'a promise is awaited, returned, or handed to a function typed to take one, never dropped';
const unheld =
    "a module holds no state: what changes lives on an object a composition creates, and a module's level binds constants alone";
const quiet =
    'a module does nothing to the world as it loads: the process, Bun and the modules of the system are reached by code a composition runs';
const ownSchedule =
    "the runtime's own schedule orders nothing the product does: a module is loaded by an import the graph reads, a stream and a file of Bun are read by the system brick's real kernel alone, and nothing waits on the collector";
const kernelled =
    'what a simulated world composes reaches time, chance, the process and the system through the kernel it is handed alone';

const waited =
    'an extension keeps no time, network or program of its own: declare a job with `every` and `why`, and reach the machine through the handle it is given';

const brick = 'core/machine/machine/composition.ts';
const door = 'core/engine/system/internal/infrastructure/local/door.ts';
const policy = 'core/engine/system/internal/infrastructure/local/peer.ts';
const engine = 'app/engine/engine.ts';
const extension = 'extensions/example/extension.ts';

const listed = 'async function listed(): Promise<void> {}\n';

export const fixturesI23: readonly Fixture[] = [
    {
        rule: 'I-23',
        breaks: 'a promise dropped by `void`',
        patch: { [brick]: `${listed}export function list(): void {\n    void listed();\n}\n` },
        says: [`${brick}: line 3 says void: ${dropped}`],
    },
    {
        rule: 'I-23',
        breaks: 'a promise dropped by a statement that ends in `.catch`',
        patch: {
            [brick]: `${listed}export function list(): void {\n    listed().catch(() => undefined);\n}\n`,
        },
        says: [`${brick}: line 3 says .catch as a statement: ${dropped}`],
    },
    {
        rule: 'I-23',
        breaks: 'a promise dropped by a statement that ends in `.then`',
        patch: {
            [brick]: `${listed}export function list(): void {\n    (listed().then(() => undefined));\n}\n`,
        },
        says: [`${brick}: line 3 says .then as a statement: ${dropped}`],
    },
];

export const fixturesI24: readonly Fixture[] = [
    {
        rule: 'I-24',
        breaks: "a `let` at the module's level",
        patch: { [brick]: 'export let count = 0;\n' },
        says: [`${brick}: line 1 binds count with let: ${unheld}`],
    },
    {
        rule: 'I-24',
        breaks: "a map at the module's level a function changes",
        patch: {
            [brick]:
                'const seen = new Map<string, number>();\nexport function list(name: string): void {\n    seen.set(name, 1);\n}\n',
        },
        says: [`${brick}: line 3 changes seen: ${unheld}`],
    },
    {
        rule: 'I-24',
        breaks: "a member of an object at the module's level stepped",
        patch: {
            [brick]:
                'const state = { count: 0 };\nexport function list(): void {\n    state.count += 1;\n}\n',
        },
        says: [`${brick}: line 3 changes state: ${unheld}`],
    },
    {
        rule: 'I-24',
        breaks: 'a value imported from the product changed',
        patch: {
            [brick]:
                "import { names } from './contract/list.ts';\nexport function list(): void {\n    names.push('x');\n}\n",
        },
        says: [`${brick}: line 3 changes names: ${unheld}`],
    },
    {
        rule: 'I-24',
        breaks: "a value a call builds at the module's level changed",
        patch: {
            [brick]:
                'const state = Object.create(null) as Record<string, number>;\nexport function list(): void {\n    state.count = 1;\n}\n',
        },
        says: [`${brick}: line 3 changes state: ${unheld}`],
    },
    {
        rule: 'I-24',
        breaks: 'a static field changed through its class',
        patch: {
            [brick]:
                'export class List {\n    static count = 0;\n}\nexport function list(): void {\n    List.count += 1;\n}\n',
        },
        says: [`${brick}: line 5 changes List: ${unheld}`],
    },
    {
        rule: 'I-24',
        breaks: 'a static field changed through `this`',
        patch: {
            [brick]:
                'export class List {\n    static count = 0;\n    static step(): void {\n        this.count += 1;\n    }\n}\n',
        },
        says: [`${brick}: line 4 changes List: ${unheld}`],
    },
    {
        rule: 'I-24',
        breaks: 'the process reached as the module loads',
        patch: { [brick]: 'export const home = process.env.HOME;\n' },
        says: [`${brick}: line 1 reaches process.env as it loads: ${quiet}`],
    },
    {
        rule: 'I-24',
        breaks: 'a function of a module of the system called as the module loads',
        patch: {
            [brick]:
                "import { readFileSync } from 'node:fs';\nexport const text = readFileSync('x', 'utf8');\n",
        },
        says: [`${brick}: line 2 calls readFileSync as it loads: ${quiet}`],
    },
    {
        rule: 'I-24',
        breaks: 'a function of the module bun called as the module loads',
        patch: { [brick]: "import { which } from 'bun';\nexport const found = which('x');\n" },
        says: [`${brick}: line 2 calls which as it loads: ${quiet}`],
    },
    {
        rule: 'I-24',
        breaks: 'a function of a module of the system named with no prefix called as the module loads',
        patch: {
            [brick]: "import { readFileSync } from 'fs';\nexport const text = readFileSync('x', 'utf8');\n",
        },
        says: [`${brick}: line 2 calls readFileSync as it loads: ${quiet}`],
    },
];

export const fixturesI25: readonly Fixture[] = [
    {
        rule: 'I-25',
        breaks: 'a module loaded by `import()`',
        patch: {
            [brick]:
                "export async function list(): Promise<unknown> {\n    return await import('./contract/list.ts');\n}\n",
        },
        says: [`${brick}: line 2 says import(): ${ownSchedule}`],
    },
    {
        rule: 'I-25',
        breaks: "the door's file loaded by a function of its face",
        patch: {
            [door]: "export async function loaded(): Promise<unknown> {\n    return await import('../../../../../../.artifacts/door/linux-arm64.door', { with: { type: 'file' } });\n}\nexport const constants = {};\n",
        },
        says: [`${door}: line 2 says import(): ${ownSchedule}`],
    },
    {
        rule: 'I-25',
        breaks: 'a stream of node',
        patch: { [brick]: "import { Readable } from 'node:stream';\nexport const list = Readable;\n" },
        says: [`${brick}: imports node:stream: ${ownSchedule}`],
    },
    {
        rule: 'I-25',
        breaks: 'a stream built',
        patch: {
            [brick]:
                'export function list(): ReadableStream<Uint8Array> {\n    return new ReadableStream();\n}\n',
        },
        says: [`${brick}: says ReadableStream: ${ownSchedule}`],
    },
    {
        rule: 'I-25',
        breaks: 'a file read through Bun',
        patch: {
            [brick]:
                "export async function list(): Promise<string> {\n    return await Bun.file('x').text();\n}\n",
        },
        says: [`${brick}: says Bun.file: ${ownSchedule}`],
    },
    {
        rule: 'I-25',
        breaks: 'a reference the collector lets go',
        patch: { [brick]: 'export const list = new WeakRef({});\n' },
        says: [`${brick}: says WeakRef: ${ownSchedule}`],
    },
    {
        rule: 'I-25',
        breaks: 'a value of the module bun',
        patch: {
            [brick]:
                "import { sleep } from 'bun';\nexport async function list(): Promise<void> {\n    await sleep(1);\n}\n",
        },
        says: [`${brick}: imports bun: ${ownSchedule}`],
    },
];

export const fixturesI26: readonly Fixture[] = [
    {
        rule: 'I-26',
        breaks: 'a loop on a timer in an extension',
        patch: {
            [extension]:
                'export function poll(): void {\n    setInterval(() => undefined, 1000);\n}\n',
        },
        says: [`${extension}: says setInterval: ${waited}`],
    },
    {
        rule: 'I-26',
        breaks: 'the network polled by an extension',
        patch: {
            [extension]:
                "export async function poll(): Promise<Response> {\n    return await fetch('https://api.github.com');\n}\n",
        },
        says: [`${extension}: says fetch: ${waited}`],
    },
    {
        rule: 'I-26',
        breaks: 'a program started by an extension outside its machine',
        patch: {
            [extension]:
                "export function poll(): unknown {\n    return Bun.spawn(['gh', 'api']);\n}\n",
        },
        says: [`${extension}: says Bun.spawn: ${waited}`],
    },
    {
        rule: 'I-26',
        breaks: "a timer in the system brick's policy",
        patch: {
            [policy]:
                "import { constants } from './door.ts';\nexport const peer = constants;\nexport function later(): void {\n    setTimeout(() => undefined, 1);\n}\n",
        },
        says: [`${policy}: says setTimeout: ${kernelled}`],
    },
    {
        rule: 'I-26',
        breaks: 'the wall clock read by the engine',
        patch: { [engine]: 'export function since(): number {\n    return Date.now();\n}\n' },
        says: [`${engine}: says Date: ${kernelled}`],
    },
    {
        rule: 'I-26',
        breaks: 'the process read by a file the engine reaches',
        patch: {
            [engine]: "import { pid } from './pid.ts';\nexport const started = pid;\n",
            'app/engine/pid.ts': 'export function pid(): number {\n    return process.pid;\n}\n',
        },
        says: [`app/engine/pid.ts: says process.pid: ${kernelled}`],
    },
    {
        rule: 'I-26',
        breaks: 'chance drawn from node:crypto',
        patch: {
            [engine]:
                "import { randomBytes } from 'node:crypto';\nexport function chance(): Uint8Array {\n    return randomBytes(4);\n}\n",
        },
        says: [`${engine}: says randomBytes of node:crypto: ${kernelled}`],
    },
    {
        rule: 'I-26',
        breaks: 'chance drawn from Math',
        patch: { [engine]: 'export function chance(): number {\n    return Math.random();\n}\n' },
        says: [`${engine}: says Math.random: ${kernelled}`],
    },
    {
        rule: 'I-26',
        breaks: 'a file of the system read by the engine',
        patch: {
            [engine]:
                "import { readFileSync } from 'node:fs';\nexport function read(): string {\n    return readFileSync('x', 'utf8');\n}\n",
        },
        says: [`${engine}: imports node:fs: ${kernelled}`],
    },
    {
        rule: 'I-26',
        breaks: 'a value of the module bun reached by the engine',
        patch: {
            [engine]:
                "import { sleep } from 'bun';\nexport async function later(): Promise<void> {\n    await sleep(1);\n}\n",
        },
        says: [`${engine}: imports bun: ${kernelled}`],
    },
    {
        rule: 'I-26',
        breaks: 'a module of node no list allows',
        patch: {
            [engine]:
                "import { inspect } from 'node:util';\nexport function shown(value: unknown): string {\n    return inspect(value);\n}\n",
        },
        says: [`${engine}: imports node:util: ${kernelled}`],
    },
    {
        rule: 'I-26',
        breaks: 'a module of node named with no prefix',
        patch: {
            [engine]:
                "import { readFileSync } from 'fs';\nexport function read(): string {\n    return readFileSync('x', 'utf8');\n}\n",
        },
        says: [`${engine}: imports fs: ${kernelled}`],
    },
    {
        rule: 'I-26',
        breaks: 'a timer reached through self',
        patch: {
            [engine]: 'export function later(): void {\n    self.setTimeout(() => undefined, 1);\n}\n',
        },
        says: [`${engine}: says setTimeout: ${kernelled}`],
    },
    {
        rule: 'I-26',
        breaks: 'chance reached through global',
        patch: {
            [engine]: 'export function chance(): number {\n    return global.Math.random();\n}\n',
        },
        says: [`${engine}: says Math.random: ${kernelled}`],
    },
    {
        rule: 'I-26',
        breaks: 'a signal the wall clock aborts',
        patch: {
            [engine]: 'export function bound(): AbortSignal {\n    return AbortSignal.timeout(5);\n}\n',
        },
        says: [`${engine}: says AbortSignal.timeout: ${kernelled}`],
    },
    {
        rule: 'I-26',
        breaks: 'a module loaded through import.meta',
        patch: {
            [engine]: "export function load(): unknown {\n    return import.meta.require('x');\n}\n",
        },
        says: [`${engine}: says import.meta.require: ${kernelled}`],
    },
    {
        rule: 'I-26',
        breaks: 'the environment read through import.meta',
        patch: {
            [engine]:
                'export function home(): string | undefined {\n    return import.meta.env.HOME;\n}\n',
        },
        says: [`${engine}: says import.meta.env: ${kernelled}`],
    },
    {
        rule: 'I-26',
        breaks: 'chance drawn from node:crypto by a key of its namespace',
        patch: {
            [engine]:
                "import * as crypto from 'node:crypto';\nexport function chance(): Uint8Array {\n    return crypto['randomBytes'](4);\n}\n",
        },
        says: [`${engine}: reaches node:crypto by a key: ${kernelled}`],
    },
    {
        rule: 'I-26',
        breaks: 'chance drawn from node:crypto destructured from its default',
        patch: {
            [engine]:
                "import crypto from 'node:crypto';\nconst { randomBytes } = crypto;\nexport function chance(): Uint8Array {\n    return randomBytes(4);\n}\n",
        },
        says: [`${engine}: reaches node:crypto destructured: ${kernelled}`],
    },
    {
        rule: 'I-26',
        breaks: 'a function built from text',
        patch: {
            [engine]: "export function built(): unknown {\n    return new Function('return 1')();\n}\n",
        },
        says: [`${engine}: says Function: ${kernelled}`],
    },
    {
        rule: 'I-26',
        breaks: 'text run by eval',
        patch: { [engine]: "export function run(): unknown {\n    return eval('1');\n}\n" },
        says: [`${engine}: says eval: ${kernelled}`],
    },
    {
        rule: 'I-26',
        breaks: 'the wall clock read through Intl',
        patch: {
            [engine]:
                "export function shown(): string {\n    return new Intl.DateTimeFormat('en').format();\n}\n",
        },
        says: [`${engine}: says Intl: ${kernelled}`],
    },
    {
        rule: 'I-26',
        breaks: 'the wall clock read through Temporal',
        patch: {
            [engine]:
                'export function now(): string {\n    return Temporal.Now.instant().toString();\n}\n',
        },
        says: [`${engine}: says Temporal: ${kernelled}`],
    },
];
