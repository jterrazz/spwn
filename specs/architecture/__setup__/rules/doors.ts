import { metaNames } from '../globals.ts';
import { factsOf } from '../graph.ts';
import type { Edge, Facts } from '../graph.ts';
import { brickOf, coreFile, isScript, proof, within, zoneOf, zoneScripts } from '../place.ts';
import type { Rule } from '../rule.ts';
import type { Tree } from '../tree.ts';

const systemDoor = 'packages/core/engine/system';
const linkDoor = 'packages/core/engine/link';
const memoryDoor = 'packages/core/engine/memory';

// value: the one adapter that loads the native door, and the face it loads it through.
const doorAdapter = `${systemDoor}/internal/infrastructure/local`;
export const doorFace = `${doorAdapter}/door.ts`;

// value: the modules of the runtime that load native code or make a loader of modules: the door's adapter's alone.
const loaders = new Set(['bun:ffi', 'module', 'node:module']);

// value: what is said of a global reached otherwise than by its dotted name, which no door can read.
const keyed =
    'a global of the runtime is reached by a dotted name alone, so that the doors read it';

// value: what is said of each crossing, the door it goes around named.
const run = `a program is run behind ${systemDoor} alone`;
const network = `the network is opened under ${linkDoor}, by the system's kernel and the face that listen, and by the connector that asks it alone`;
const database = `the database is opened under ${memoryDoor} alone`;
const written = `a file is written behind ${systemDoor} alone`;
const read = `a file is read behind ${systemDoor} alone`;
const loaded = `the native door is loaded by ${doorAdapter} alone`;
const aside = `a member of the module of files is called where it is named, behind ${systemDoor} alone, so that the doors read what it does`;

const runners = new Set(['child_process', 'node:child_process']);
const sockets = new Set([
    'dgram',
    'http',
    'http2',
    'https',
    'net',
    'node:dgram',
    'node:http',
    'node:http2',
    'node:https',
    'node:net',
    'node:tls',
    'tls',
]);
const fileModules = new Set(['fs', 'fs/promises', 'node:fs', 'node:fs/promises']);

const writes = new Set(
    'appendFile appendFileSync chmod chmodSync chown chownSync copyFile copyFileSync cp cpSync createWriteStream lchown lchownSync link linkSync mkdir mkdirSync mkdtemp mkdtempSync rename renameSync rm rmSync rmdir rmdirSync symlink symlinkSync truncate truncateSync unlink unlinkSync utimes utimesSync write writeFile writeFileSync writeSync'.split(
        ' ',
    ),
);
const reads = new Set(
    'access accessSync createReadStream exists existsSync glob globSync lstat lstatSync open openSync opendir opendirSync read readFile readFileSync readSync readdir readdirSync readlink readlinkSync realpath realpathSync stat statSync watch watchFile'.split(
        ' ',
    ),
);

// value: the globals of Bun and the platform a door is reached by, each with what it reaches.
const reachedBy: Readonly<Record<string, string>> = {
    'Bun.$': run,
    'Bun.connect': network,
    'Bun.file': read,
    'Bun.listen': network,
    'Bun.serve': network,
    'Bun.spawn': run,
    'Bun.spawnSync': run,
    'Bun.udpSocket': network,
    'Bun.write': written,
    WebSocket: network,
    fetch: network,
    'process.dlopen': loaded,
};

type Place = { readonly file: string; readonly listens: boolean };

// value: whether a file is of the face of the program that listens, its engine, or of the one connector of the
// command line that asks it through its socket.
function listens(tree: Tree, file: string): boolean {
    const zone = zoneOf(tree, file);
    return (
        tree.zones.get(zone)?.program === true &&
        (within(file, `${zone}/engine`) ||
            within(file, `${zone}/cli/infrastructure/outbound/engine`))
    );
}

function opens(place: Place, reach: string): boolean {
    if (reach === network) {
        return within(place.file, linkDoor) || within(place.file, doorAdapter) || place.listens;
    }
    if (reach === database) {
        return within(place.file, memoryDoor);
    }
    if (reach === keyed || reach === extensionAlone) {
        return false;
    }
    return within(place.file, reach === loaded ? doorAdapter : systemDoor);
}

type Crossing = { readonly name: string; readonly reach: string };

function extensionCode(tree: Tree, file: string): boolean {
    return tree.bricks.get(brickOf(tree, file))?.extension === true;
}

function native(path: string): boolean {
    return path.endsWith('.door') || path.endsWith('.node');
}

// invariant: a file is the door when it is its face or its built file, or when it exports again, at any depth, a
// file that is.
function doorway(tree: Tree, path: string, seen: Set<string>): boolean {
    if (path === doorFace || native(path)) {
        return true;
    }
    if (seen.has(path) || !isScript(path)) {
        return false;
    }
    seen.add(path);
    return factsOf(tree, path).reexports.some(
        (target) => target.kind === 'local' && doorway(tree, target.path, seen),
    );
}

function byEdge(tree: Tree, edge: Edge): Crossing | undefined {
    const { target } = edge;
    if (target.kind === 'local') {
        return doorway(tree, target.path, new Set())
            ? { name: target.path, reach: loaded }
            : undefined;
    }
    if (native(edge.specifier) || loaders.has(edge.specifier)) {
        return { name: edge.specifier, reach: loaded };
    }
    if (runners.has(edge.specifier)) {
        return { name: edge.specifier, reach: run };
    }
    if (sockets.has(edge.specifier)) {
        return { name: edge.specifier, reach: network };
    }
    return edge.specifier === 'bun:sqlite' ? { name: edge.specifier, reach: database } : undefined;
}

// value: what a global reaches: no door when it is reached by a key, destructured or held as a value; the native
// door for any member of CommonJS's `module`; else what the table says, if anything.
function reachOf(global: string): string | undefined {
    if (/ (?:by a key|destructured|as a value)$/u.test(global)) {
        return keyed;
    }
    return global.startsWith('module.') ? loaded : reachedBy[global];
}

// value: what is said of an extension that reaches the runtime around the API.
const extensionAlone =
    'an extension reaches the runtime through the API alone: no member of Bun or of process, no Worker, and of import.meta the names of its own module';

// value: the globals and forms of `import.meta` an extension's code may not say, whatever they reach: an allow-list,
// so a member of Bun or of `import.meta` the doors do not list yet is refused all the same.
function aroundTheApi(facts: Facts): readonly Crossing[] {
    const globals = facts.globals.filter(
        (global) => reachOf(global) !== keyed && /^(?:Bun|process|Worker)\b/u.test(global),
    );
    const metas = facts.metas.filter((meta) => !metaNames.has(meta.slice('import.meta.'.length)));
    return [...globals, ...metas].map((name) => ({ name, reach: extensionAlone }));
}

function said(facts: Facts): readonly Crossing[] {
    const called = facts.calls
        .filter((call) => fileModules.has(call.module))
        .flatMap((call) => {
            if (writes.has(call.name)) {
                return [{ name: call.name, reach: written }];
            }
            return reads.has(call.name) ? [{ name: call.name, reach: read }] : [];
        });
    const reached = facts.globals.flatMap((global) => {
        const reach = reachOf(global);
        return reach === undefined ? [] : [{ name: global, reach }];
    });
    return [...called, ...reached];
}

// value: the adapters that still read a file outside the door, each by its one file with why it is not behind the door
// yet; a line leaves when its adapter comes behind it. A listed file may read; it still writes, runs and opens nothing
// but through its door.
const readsOutside: Readonly<Record<string, string>> = {
    'packages/extensions/machines/storage/internal/infrastructure/local/folder.ts':
        'the storage extension sizes a folder of the host its grant host-files names, which the door has no act for',
};

// value: what is said of a file listed as still reading outside its door that reads nothing.
const leaves =
    'listed as still reading outside its door, and reads no file: its line leaves the list';

// invariant: product code reaches a real system through one door each, and the native door through its one adapter;
// a proof is no product code. No adapter writes, runs or opens outside its door; the files listed in `readsOutside`
// alone read outside it, each listed by its one file, and a listed file that reads nothing is named, so its line
// leaves. An extension's code says no member of Bun or of `process`, no `Worker` and no `import.meta` but a name of its
// own module, whatever the doors list.
export const doors: Rule = {
    check(tree) {
        const reading = new Set<string>();
        const crossings = zoneScripts(tree)
            .filter((file) => !proof(tree, file))
            .flatMap((file) => {
                const place = { file, listens: listens(tree, file) };
                const facts = factsOf(tree, file);
                const imported = facts.edges
                    .flatMap((edge) => {
                        const crossing = byEdge(tree, edge);
                        return crossing === undefined ? [] : [crossing];
                    })
                    .filter((crossing) => !opens(place, crossing.reach))
                    .map((crossing) => `${file}: imports ${crossing.name}: ${crossing.reach}`);
                const around = extensionCode(tree, file) ? aroundTheApi(facts) : [];
                const listed = Object.hasOwn(readsOutside, file);
                const spoken = [
                    ...said(facts).filter(
                        (crossing) => !around.some((one) => one.name === crossing.name),
                    ),
                    ...around,
                ]
                    .filter((crossing) => {
                        if (listed && crossing.reach === read) {
                            reading.add(file);
                            return false;
                        }
                        return !opens(place, crossing.reach);
                    })
                    .map((crossing) => `${file}: says ${crossing.name}: ${crossing.reach}`);
                const holds = facts.held
                    .filter((member) => fileModules.has(member.module) && !opens(place, aside))
                    .map((member) => `${file}: holds ${member.name}: ${aside}`);
                return [...new Set([...imported, ...spoken, ...holds])];
            });
        const unread = Object.keys(readsOutside)
            .filter((file) => tree.files.read(file) !== undefined && !reading.has(file))
            .toSorted()
            .map((file) => `${file}: ${leaves}`);
        return [...crossings, ...unread];
    },
    id: 'I-16',
    name: 'one door per real system',
    protects:
        "a program is run and a file is read and written behind `packages/core/engine/system`, the network is opened by `packages/core/engine/link` and the face that listens, the database by `packages/core/engine/memory`, and the native door is loaded by the system brick's local adapter alone",
};

// value: a folder of the home opened through the door of files.
const opensHome = /\bFolder\(\s*home\s*\)/gu;

// invariant: product code opens the home in one place, the file that names the bricks of the spaces counted with the
// zones; a proof opens the folder it is handed, and is no product code.
export const homed: Rule = {
    check(tree) {
        const places = [...zoneScripts(tree), coreFile]
            .filter((file) => !proof(tree, file))
            .flatMap((file) =>
                [...(tree.files.read(file) ?? '').matchAll(opensHome)].map(() => file),
            );
        return places.length < 2
            ? []
            : [
                  `the home is opened in ${String(places.length)} places, ${places.join(', ')}: it is opened once, and handed as \`host.Home\``,
              ];
    },
    id: 'I-17',
    name: 'the home has one owner',
    protects:
        'the home of the account the engine runs as is opened through the door of files in one place, `host.Home`, so every file of it an extension reaches goes by one grant check and one refusal of the folders another program keeps there',
};
