import { join, relative, resolve } from 'node:path';
import ts from 'typescript';

import { initializerOf, isAlias, literalOf, membersOf, namesOf, ownName } from './literals.ts';

const up = '../../../..';

export const root: string = resolve(import.meta.dir, up);

// invariant: a surface names a file from the folder of the packages, so where that folder lies is no part of the mark,
// which tells two builds apart by their API alone.
const packages = join(root, 'packages');

// value: one API of the core: the faces a package export names, and its folder, where its `api.txt` is written.
export type Api = {
    readonly folder: string;
    readonly faces: readonly string[];
};

// value: the API whose surface tells two builds apart, and the module its mark is written in.
export const marked = {
    file: 'packages/core/extension/mark.generated.ts',
    folder: 'packages/core/extension',
} as const;

export const apis: readonly Api[] = [
    {
        faces: ['packages/core/extension/index.ts', 'packages/core/extension/display.ts'],
        folder: 'packages/core/extension',
    },
    {
        faces: ['packages/core/plugin/plugin.ts', 'packages/core/plugin/manifest.ts'],
        folder: 'packages/core/plugin',
    },
];

// value: files read in place of the tree's, by their path from the root: what a fixture changes.
export type Overlay = Readonly<Record<string, string>>;

type Named = { readonly file: string; readonly name: string };

type Read = {
    readonly checker: ts.TypeChecker;
    readonly declared: ReadonlyMap<string, ts.SourceFile>;
    readonly program: ts.Program;
    readonly scopes: Map<string, ReadonlyMap<string, ts.Symbol>>;
};

function optionsOf(): ts.CompilerOptions {
    const parsed = ts.getParsedCommandLineOfConfigFile(
        join(root, 'packages/core/tsconfig.json'),
        {},
        {
            ...ts.sys,
            onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
                throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
            },
        },
    );
    if (parsed === undefined) {
        throw new Error('packages/core/tsconfig.json is not read');
    }
    return { ...parsed.options, declaration: true, emitDeclarationOnly: true, noEmit: false };
}

// invariant: a file of the disk is parsed once for every program of a run: each is built from the same options of
// `packages/core/tsconfig.json`, which alone say how a file is parsed and bound, and no proof writes in the tree it reads.
const parsed = new Map<string, ts.SourceFile | undefined>();

function parsedOnce(
    path: string,
    parse: () => ts.SourceFile | undefined,
): ts.SourceFile | undefined {
    if (!parsed.has(path)) {
        parsed.set(path, parse());
    }
    return parsed.get(path);
}

function hostOf(options: ts.CompilerOptions, overlay: Overlay): ts.CompilerHost {
    const host = ts.createCompilerHost(options, true);
    const laid = new Map(Object.entries(overlay).map(([path, text]) => [join(root, path), text]));
    return {
        ...host,
        fileExists: (path) => laid.has(path) || host.fileExists(path),
        getSourceFile: (path, version) => {
            const text = laid.get(path);
            return text === undefined
                ? parsedOnce(path, () => host.getSourceFile(path, version))
                : ts.createSourceFile(path, text, version, true);
        },
        readFile: (path) => laid.get(path) ?? host.readFile(path),
    };
}

// invariant: a face is written with every type it names: under `isolatedDeclarations` the files of the API's folder
// declare what they export by their own text, so the surface never moves with the compiler's inference.
function isolated(api: Api, overlay: Overlay, options: ts.CompilerOptions): void {
    const strict = { ...options, isolatedDeclarations: true };
    const faces = api.faces.map((face) => join(root, face));
    const program = ts.createProgram(faces, strict, hostOf(strict, overlay));
    const folder = `${join(root, api.folder)}/`;
    const said = [
        ...program.getDeclarationDiagnostics(),
        ...program.getSemanticDiagnostics(),
    ].flatMap((diagnostic) => {
        const { file } = diagnostic;
        if (file === undefined || !file.fileName.startsWith(folder)) {
            return [];
        }
        const { line } = file.getLineAndCharacterOfPosition(diagnostic.start ?? 0);
        const words = ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ');
        return [`${relative(root, file.fileName)}:${String(line + 1)}: ${words}`];
    });
    if (said.length > 0) {
        throw new Error(`the API is not written for isolatedDeclarations:\n${said.join('\n')}`);
    }
}

export function programOf(paths: readonly string[], overlay: Overlay): ts.Program {
    const options = optionsOf();
    return ts.createProgram(
        paths.map((path) => join(root, path)),
        options,
        hostOf(options, overlay),
    );
}

function readOf(api: Api, overlay: Overlay): Read {
    const options = optionsOf();
    isolated(api, overlay, options);
    const faces = api.faces.map((face) => join(root, face));
    const program = ts.createProgram(faces, options, hostOf(options, overlay));
    const declared = new Map<string, ts.SourceFile>();
    const kept = (path: string, text: string): void => {
        const source = path.replace(/\.d\.ts$/u, '.ts');
        declared.set(source, ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true));
    };
    program.emit(undefined, kept, undefined, true);
    return { checker: program.getTypeChecker(), declared, program, scopes: new Map() };
}

function resolvedOf(read: Read, symbol: ts.Symbol): Named | undefined {
    const target = isAlias(symbol) ? read.checker.getAliasedSymbol(symbol) : symbol;
    const [declaration] = target.declarations ?? [];
    const file = declaration?.getSourceFile().fileName;
    const inside =
        file !== undefined &&
        file.startsWith(`${packages}/core/`) &&
        !file.includes('/node_modules/');
    return inside ? { file, name: target.name } : undefined;
}

function exportsOf(read: Read, face: string): readonly ts.Symbol[] {
    const source = read.program.getSourceFile(join(root, face));
    const module = source === undefined ? undefined : read.checker.getSymbolAtLocation(source);
    return module === undefined ? [] : read.checker.getExportsOfModule(module);
}

function faceLines(read: Read, face: string): readonly string[] {
    const lines = exportsOf(read, face).map((symbol) => {
        const at = resolvedOf(read, symbol);
        return `    ${symbol.name}${at === undefined ? '' : `  ${relative(packages, at.file)}`}`;
    });
    return [`face ${relative(packages, join(root, face))}`, ...lines.toSorted()];
}

function scopeOf(read: Read, file: string): ReadonlyMap<string, ts.Symbol> {
    const kept = read.scopes.get(file);
    if (kept !== undefined) {
        return kept;
    }
    const source = read.program.getSourceFile(file);
    const meanings = [ts.SymbolFlags.Type, ts.SymbolFlags.Value, ts.SymbolFlags.Alias];
    const scope = new Map(
        source === undefined
            ? []
            : meanings.flatMap((meaning) =>
                  read.checker
                      .getSymbolsInScope(source, meaning)
                      .map((symbol) => [symbol.name, symbol] as const),
              ),
    );
    read.scopes.set(file, scope);
    return scope;
}

// value: the declarations a name has in the emitted file of its source, printed, its literal and members after, and
// the declarations their types name.
function declarationOf(
    read: Read,
    named: Named,
): { readonly text: string; readonly reached: readonly Named[] } {
    const dts = read.declared.get(named.file);
    const source = read.program.getSourceFile(named.file);
    if (dts === undefined || source === undefined) {
        return { reached: [], text: '' };
    }
    const statements = dts.statements.filter((statement) =>
        namesOf(statement).includes(named.name),
    );
    const printer = ts.createPrinter({ removeComments: true });
    const initializer = initializerOf(source, named.name);
    // invariant: the mark is the hash of the surface, so the surface writes its declaration and never its literal.
    const literal = named.file === join(root, marked.file) ? undefined : literalOf(initializer);
    const text = [
        ...statements.map((statement) =>
            printer.printNode(ts.EmitHint.Unspecified, statement, dts),
        ),
        ...(literal === undefined ? [] : [`    = ${literal}`]),
        ...membersOf(initializer),
    ].join('\n');
    const scope = scopeOf(read, named.file);
    const reached: Named[] = [];
    const visit = (node: ts.Node): void => {
        const symbol = ts.isIdentifier(node) && !ownName(node) ? scope.get(node.text) : undefined;
        const at = symbol === undefined ? undefined : resolvedOf(read, symbol);
        if (at !== undefined) {
            reached.push(at);
        }
        ts.forEachChild(node, visit);
    };
    for (const statement of statements) {
        visit(statement);
    }
    return { reached, text };
}

function rolledUp(read: Read, api: Api): ReadonlyMap<string, readonly string[]> {
    const queue: Named[] = api.faces.flatMap((face) =>
        exportsOf(read, face).flatMap((symbol) => resolvedOf(read, symbol) ?? []),
    );
    const seen = new Set<string>();
    const printed = new Map<string, string[]>();
    for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
        const key = `${next.file} ${next.name}`;
        if (!seen.has(key)) {
            seen.add(key);
            const { reached, text } = declarationOf(read, next);
            const file = relative(packages, next.file);
            printed.set(file, [...(printed.get(file) ?? []), text]);
            queue.push(...reached);
        }
    }
    return printed;
}

// invariant: the surface is every exported name of each face, then every declaration it reaches through the types it
// names, in the API and in the kernel alike, each once by file and name, comments removed; each const is followed by
// its literal, and a const written as an object by one line per member, sorted. A line removed is a break, a line
// added an addition.
export function emit(api: Api, overlay: Overlay = {}): string {
    const read = readOf(api, overlay);
    const faces = api.faces.flatMap((face) => faceLines(read, face));
    const body = [...rolledUp(read, api).entries()]
        .toSorted(([a], [b]) => a.localeCompare(b))
        .map(([file, declarations]) => [`file ${file}`, ...declarations.toSorted()].join('\n'));
    return `${faces.join('\n')}\n\n${body.join('\n\n')}\n`;
}
