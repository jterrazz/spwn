import { join, relative, resolve } from 'node:path';
import ts from 'typescript';

import { initializerOf, isAlias, literalOf, membersOf, namesOf, ownName } from './literals.ts';

const up = '../../../..';

export const root: string = resolve(import.meta.dir, up);

// value: one API of the core: the faces a package export names, its folder, where its `api.txt` is written, and the
// face that says its number.
export type Api = {
    readonly folder: string;
    readonly faces: readonly string[];
    readonly numbered: string;
};

export const apis: readonly Api[] = [
    {
        faces: ['core/extension/index.ts', 'core/extension/display.ts'],
        folder: 'core/extension',
        numbered: 'core/extension/display.ts',
    },
    {
        faces: ['core/plugin/plugin.ts', 'core/plugin/manifest.ts'],
        folder: 'core/plugin',
        numbered: 'core/plugin/plugin.ts',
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
        join(root, 'core/tsconfig.json'),
        {},
        {
            ...ts.sys,
            onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
                throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
            },
        },
    );
    if (parsed === undefined) {
        throw new Error('core/tsconfig.json is not read');
    }
    return { ...parsed.options, declaration: true, emitDeclarationOnly: true, noEmit: false };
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
                ? host.getSourceFile(path, version)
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
        file !== undefined && file.startsWith(`${root}/core/`) && !file.includes('/node_modules/');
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
        return `    ${symbol.name}${at === undefined ? '' : `  ${relative(root, at.file)}`}`;
    });
    return [`face ${face}`, ...lines.toSorted()];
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
    const literal = literalOf(initializer);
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
            const file = relative(root, next.file);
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
    const numbered = read.program.getSourceFile(join(root, api.numbered));
    const said = numbered === undefined ? undefined : literalOf(initializerOf(numbered, 'api'));
    if (said === undefined) {
        throw new Error(`${api.numbered} says no \`api\` as a number`);
    }
    const faces = api.faces.flatMap((face) => faceLines(read, face));
    const body = [...rolledUp(read, api).entries()]
        .toSorted(([a], [b]) => a.localeCompare(b))
        .map(([file, declarations]) => [`file ${file}`, ...declarations.toSorted()].join('\n'));
    return `api: ${said}\n\n${faces.join('\n')}\n\n${body.join('\n\n')}\n`;
}

// value: the number an emitted surface opens with.
export function numberOf(surface: string): number | undefined {
    const number = /^api: (?<number>\d+)\n/u.exec(surface)?.groups?.number;
    return number === undefined ? undefined : Number(number);
}

// value: whether a surface lists its faces, as the port's does and the Go's never did.
function emittedSurface(surface: string): boolean {
    return /^face /mu.test(surface);
}

// invariant: a surface that changed keeps no number it had: Go's `Raised` (`surface.go:97`), said before anything is
// written. The Go's surface is replaced once by the port's at its number, the baseline.
export function refused(
    committed: string | undefined,
    emitted: string,
    file: string,
): string | undefined {
    if (committed === undefined || committed === emitted || !emittedSurface(committed)) {
        return undefined;
    }
    const before = numberOf(committed);
    return before !== undefined && before === numberOf(emitted)
        ? `${file}: the surface changed and its number is still ${String(before)}: raise \`api\` with the change`
        : undefined;
}
