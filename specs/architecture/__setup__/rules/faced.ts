import { parsed, textOf } from '../fields.ts';
import type { Fields } from '../fields.ts';
import { factsOf } from '../graph.ts';
import { api, brickOf, brickPaths, isScript, proves, walk, zoneOf } from '../place.ts';
import type { Target } from '../resolve.ts';
import type { Rule } from '../rule.ts';
import type { Tree } from '../tree.ts';

// value: one face of a program, a folder its declaration names, and what its `face.yaml` says.
type Face = {
    readonly fields: Fields;
    readonly path: string;
};

// value: the faces the bricks of the tree name, each read from its folder's `face.yaml`, in the order of their paths.
function facesOf(tree: Tree): readonly Face[] {
    return brickPaths(tree)
        .flatMap((brick) =>
            (tree.bricks.get(brick)?.faces ?? []).map((name) => {
                const path = `${brick}/${name}`;
                return { fields: parsed(tree.files.read(`${path}/face.yaml`)) ?? {}, path };
            }),
        )
        .toSorted((one, other) => one.path.localeCompare(other.path));
}

// value: the kinds of file that are code, in any language of the tree.
const code = /\.(?:go|[cm]?tsx?|swift|rs)$/u;

function isCode(path: string): boolean {
    return code.test(path);
}

const unread = 'README.md';

// value: what an outline holds beyond its README and its declaration, each file one line.
function beyondOutline(
    tree: Tree,
    folder: string,
    declarations: readonly string[],
): readonly string[] {
    return walk(tree, folder, () => true)
        .filter((file) => {
            const inside = file.slice(folder.length + 1);
            return inside !== unread && !declarations.includes(inside);
        })
        .map(
            (file) =>
                `${file}: inside an outline, which holds its README and its declaration alone`,
        );
}

function emptyLiving(tree: Tree, folder: string): readonly string[] {
    return walk(tree, folder, isCode).length === 0
        ? [`${folder}: declared living, and holds no code`]
        : [];
}

// value: what a brick, an extension or the program says of its emptiness.
function brickEmptiness(tree: Tree, path: string): readonly string[] {
    const brick = tree.bricks.get(path);
    if (brick?.status === 'outline') {
        return beyondOutline(
            tree,
            path,
            brick.extension ? ['extension.yaml', 'extension.ts'] : [brick.declaration],
        );
    }
    return brick?.status === 'living' ? emptyLiving(tree, path) : [];
}

// invariant: an outline holds its README and its declaration alone, and a living unit holds code: code enters a unit
// in the change that flips its status, never unseen.
export const emptiness: Rule = {
    check(tree) {
        const zones = [...tree.zones.keys()]
            .toSorted()
            .flatMap((zone) =>
                textOf(parsed(tree.files.read(`${zone}/zone.yaml`))?.status) === 'outline'
                    ? beyondOutline(tree, zone, ['zone.yaml'])
                    : [],
            );
        const faces = facesOf(tree).flatMap(({ fields, path }) => {
            const status = textOf(fields.status);
            if (status === 'outline') {
                return beyondOutline(tree, path, ['face.yaml']);
            }
            return status === 'living' ? emptyLiving(tree, path) : [];
        });
        return [
            ...brickPaths(tree).flatMap((path) => brickEmptiness(tree, path)),
            ...zones,
            ...faces,
        ];
    },
    id: 'D-02',
    name: 'an outline is its README and its declaration, a living unit holds code',
    protects: 'code enters a unit in a change that flips its status, never unseen',
};

const fetches = /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource)\b/u;

// value: the one file of the API a display and a face draw with.
const displayApi = `${api}/display.ts`;

// value: how a finding names an import: a file of the tree by its path from the root, anything else as it is written.
function named(target: Target, specifier: string): string {
    return target.kind === 'local' ? target.path : specifier;
}

function localPath(target: Target): string {
    return target.kind === 'local' ? target.path : '';
}

// value: what a file of a display imports that is neither its own, ui, the API, nor a library of its proofs.
function displayImports(tree: Tree, display: string, file: string): readonly string[] {
    return factsOf(tree, file).edges.flatMap(({ specifier, target }) => {
        const path = localPath(target);
        const allowed =
            path.startsWith(`${display}/`) ||
            zoneOf(tree, path) === 'packages/ui' ||
            path === displayApi ||
            proves(tree, file, specifier);
        return allowed
            ? []
            : [
                  `${file}: imports ${named(target, specifier)}: a display imports its own files, the generated types of its contract, the API (${displayApi}) and ui`,
              ];
    });
}

// invariant: a display draws the document it is given: it never fetches, and imports its own files, the API and ui.
export const displays: Rule = {
    check(tree) {
        return brickPaths(tree).flatMap((brick) => {
            const display = `${brick}/display`;
            return walk(tree, display, isScript).flatMap((file) => {
                const said = fetches.exec(tree.files.read(file) ?? '')?.[0];
                return [
                    ...(said === undefined
                        ? []
                        : [
                              `${file}: says ${said}: a display never fetches; it draws the document it is given, and a face does the asking`,
                          ]),
                    ...displayImports(tree, display, file),
                ];
            });
        });
    },
    id: 'D-04',
    name: 'a display never fetches',
    protects:
        'a display draws the document it is given, so every face shows the same thing: it imports its own files, the generated types of its contract, the API and ui',
};

// value: the faces of the one program; the window, the Guide and the menu bar are parts of the desktop.
const programFaces: readonly string[] = ['cli', 'engine', 'desktop'];

// value: what draws a page, and the API of the desktop's shell.
const renderer: readonly string[] = ['react', 'react-dom'];
const shellApi: readonly string[] = ['@tauri-apps'];

function of(names: readonly string[], specifier: string): boolean {
    return names.some((name) => specifier === name || specifier.startsWith(`${name}/`));
}

// value: the folders that hold the TypeScript of a desktop app.
function faceFolders(tree: Tree): readonly string[] {
    return brickPaths(tree)
        .map((brick) => `${brick}/desktop/src`)
        .filter((folder) => tree.files.list(folder).length > 0);
}

// value: where a file of a desktop app stands: at its root or in its composition, in an adapter in or out.
type Standing = {
    readonly inbound: boolean;
    readonly outbound: boolean;
    readonly whole: boolean;
};

function standingOf(face: string, file: string): Standing {
    const within = file.slice(face.length + 1);
    return {
        inbound: within.startsWith('infrastructure/inbound/'),
        outbound: within.startsWith('infrastructure/outbound/'),
        whole: !within.includes('/') || within.startsWith('composition/'),
    };
}

// value: one import of a file, as it is written and where it lands.
type Edge = {
    readonly specifier: string;
    readonly target: Target;
};

// value: what is wrong with where a file imports the shell or the renderer from, or nothing.
function misdrawn(at: Standing, file: string, specifier: string): string | undefined {
    if (of(shellApi, specifier) && !at.whole && !at.inbound && !at.outbound) {
        return `${file}: imports ${specifier}: the API of the shell is imported by \`infrastructure/\` and the composition alone; the application of a face knows no shell`;
    }
    return of(renderer, specifier) && !at.whole && !at.inbound
        ? `${file}: imports ${specifier}: a page is drawn in \`infrastructure/inbound\` alone; the application of a face draws nothing, and what reaches out draws nothing`
        : undefined;
}

// value: whether a face may import what an import lands on: its own files, a display, the runtime, ui or the API.
function faceReaches(tree: Tree, face: string, { specifier, target }: Edge): boolean {
    const path = localPath(target);
    const brick = brickOf(tree, path);
    const inside = brick === '' ? path : path.slice(brick.length + 1);
    return (
        of(shellApi, specifier) ||
        of(renderer, specifier) ||
        path.startsWith(`${face}/`) ||
        (path !== '' && inside.startsWith('display/')) ||
        specifier.startsWith('node:') ||
        zoneOf(tree, path) === 'packages/ui' ||
        path === displayApi
    );
}

// value: what is wrong with one import of a file of a desktop app, or nothing.
function faceImport(tree: Tree, face: string, file: string, edge: Edge): string | undefined {
    // invariant: only the offline document port may bind this pure reader. A page never calls the kernel.
    const bindsDraft =
        file === 'apps/desktop/src/composition/documents.ts' &&
        edge.specifier === '@spwn/core/kernel/schema/draft' &&
        localPath(edge.target) === 'packages/core/kernel/schema/draft.ts';
    if (bindsDraft || proves(tree, file, edge.specifier)) {
        return undefined;
    }
    const drawn = misdrawn(standingOf(face, file), file, edge.specifier);
    if (drawn !== undefined || faceReaches(tree, face, edge)) {
        return drawn;
    }
    return `${file}: imports ${named(edge.target, edge.specifier)}: a face holds no rule; it imports a display, the API, ui, its own files, and what the runtime gives it to ask with`;
}

// invariant: the program has three faces, and each is thin: no face holds a `domain/`, and the desktop's application
// knows neither its shell nor what draws.
export const faces: Rule = {
    check(tree) {
        const declared = facesOf(tree).flatMap(({ path }) => [
            ...(programFaces.includes(path.slice(path.lastIndexOf('/') + 1))
                ? []
                : [
                      `${path}: a program has three faces, ${programFaces.join(', ')}: the window, the Guide and the menu bar are parts of the desktop`,
                  ]),
            ...walk(tree, path, () => true)
                .filter((file) => file.split('/').slice(0, -1).includes('domain'))
                .map(
                    (file) =>
                        `${file}: a face holds no rule, so it holds no \`domain/\`: every rule is the core's`,
                ),
        ]);
        const imported = faceFolders(tree).flatMap((face) =>
            walk(tree, face, isScript).flatMap((file) =>
                factsOf(tree, file).edges.flatMap((edge) => {
                    const wrong = faceImport(tree, face, file, edge);
                    return wrong === undefined ? [] : [wrong];
                }),
            ),
        );
        return [...declared, ...imported];
    },
    id: 'D-05',
    name: 'a face holds no rule',
    protects:
        "the program has three faces, and each is thin: the desktop app holds a display, ui and the asking, and no `domain/`, since every rule is the core's; its application knows neither its shell nor what draws, which `infrastructure/` and the composition import",
};
