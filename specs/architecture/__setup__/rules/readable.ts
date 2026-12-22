import ts from 'typescript';

import { brickOf } from '../place.ts';
import type { Rule } from '../rule.ts';
import { lineOf, nodesOf, productFiles, sourceOf, unwrapped } from '../syntax.ts';
import type { Tree } from '../tree.ts';

// value: the shape of a code, `<noun>.<what-failed>`, and the four types of the kernel a failure says.
const codeShape = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/u;
const types: ReadonlySet<string> = new Set(['failed', 'needsConfirmation', 'notFound', 'refused']);
const typeTexts: ReadonlySet<string> = new Set([
    'failed',
    'needs-confirmation',
    'not-found',
    'refused',
]);

function written(node: ts.Expression | undefined): string | undefined {
    const at = node === undefined ? undefined : unwrapped(node);
    return at !== undefined && (ts.isStringLiteral(at) || ts.isNoSubstitutionTemplateLiteral(at))
        ? at.text
        : undefined;
}

function typed(source: ts.SourceFile, node: ts.Expression | undefined): boolean {
    const at = node === undefined ? undefined : unwrapped(node);
    if (at === undefined) {
        return false;
    }
    if (ts.isIdentifier(at)) {
        return types.has(importedAs(source, at.text));
    }
    if (ts.isPropertyAccessExpression(at)) {
        return types.has(at.name.text);
    }
    return typeTexts.has(written(at) ?? '');
}

function named(property: ts.ObjectLiteralElementLike): string | undefined {
    return (ts.isPropertyAssignment(property) || ts.isShorthandPropertyAssignment(property)) &&
        (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))
        ? property.name.text
        : undefined;
}

// value: the fields of an object literal under their names, or undefined when one is not written as a named field.
function fieldsOf(
    literal: ts.ObjectLiteralExpression,
): ReadonlyMap<string, ts.Expression> | undefined {
    const fields = new Map<string, ts.Expression>();
    for (const property of literal.properties) {
        const name = named(property);
        if (name === undefined || !ts.isPropertyAssignment(property)) {
            return undefined;
        }
        fields.set(name, property.initializer);
    }
    return fields;
}

function isMode(node: ts.Node): node is ts.NewExpression {
    if (!ts.isNewExpression(node)) {
        return false;
    }
    const made = node.expression;
    return (
        (ts.isIdentifier(made) && made.text === 'Mode') ||
        (ts.isPropertyAccessExpression(made) && made.name.text === 'Mode')
    );
}

// value: whether a function says it answers a failure.
function answersMode(node: ts.Node): node is ts.SignatureDeclaration {
    if (!ts.isFunctionLike(node) || node.type === undefined) {
        return false;
    }
    const answer = node.type;
    return (
        ts.isTypeReferenceNode(answer) &&
        (ts.isIdentifier(answer.typeName) ? answer.typeName.text : answer.typeName.right.text) ===
            'Mode'
    );
}

// value: the one file that makes a failure from a value made elsewhere: the kernel's carrier, which tells a failure
// that crossed from another process word for word, as the oracle's wire copied the fields (wire.go:172).
const carrier = 'core/kernel/command/carried.ts';

// value: whether a failure's one argument is written where it is, an object or a text.
function literalOrText(node: ts.Expression): boolean {
    const at = unwrapped(node);
    return ts.isObjectLiteralExpression(at) || written(at) !== undefined;
}

// value: the functions a node stands in, the nearest first.
function functionsAround(node: ts.Node): readonly ts.Node[] {
    const around: ts.Node[] = [];
    for (let up: ts.Node = node.parent; !ts.isSourceFile(up); up = up.parent) {
        around.push(...(ts.isFunctionLike(up) ? [up] : []));
    }
    return around;
}

// value: the name a file's import gives one of its names, or the name itself.
function importedAs(source: ts.SourceFile, local: string): string {
    for (const statement of source.statements) {
        const bound = ts.isImportDeclaration(statement)
            ? statement.importClause?.namedBindings
            : undefined;
        const found =
            bound !== undefined && ts.isNamedImports(bound)
                ? bound.elements.find((element) => element.name.text === local)
                : undefined;
        if (found !== undefined) {
            return (found.propertyName ?? found.name).text;
        }
    }
    return local;
}

// value: what is wrong with the fields of one failure whose code is written, or nothing.
function failureFields(
    source: ts.SourceFile,
    at: string,
    code: string,
    fields: ReadonlyMap<string, ts.Expression>,
): string | undefined {
    if (!typed(source, fields.get('type'))) {
        return `${at}: the failure ${code} does not say its type, one of the four of the kernel: the status its command exits with is computed from it`;
    }
    if ((written(fields.get('when')) ?? '').trim() === '') {
        return `${at}: the failure ${code} does not hold its sentence: \`when\` is one text, word for word what a person reads`;
    }
    return (written(fields.get('repair')) ?? '').trim() === ''
        ? `${at}: the failure ${code} does not hold its repair: \`repair\` is one text, what a person does next`
        : undefined;
}

// value: whether a file is of the specimen extension, whose failures copy the ones it shows.
function specimen(tree: Tree, file: string): boolean {
    const brick = tree.bricks.get(brickOf(tree, file));
    return (
        brick?.extension === true &&
        brick.path.slice(brick.path.lastIndexOf('/') + 1) === tree.zones.get(brick.zone)?.specimen
    );
}

const builds =
    'a failure is one literal of a contract, with its code, its type, its sentence and its repair written in it, and no function builds one';

// value: what one `new Mode` says wrong, the code it declares, or both: a failure whose code is written keeps it,
// whatever else it says wrong, as the oracle registers a code before it reads the type, the sentence and the repair.
type Judged = { readonly code?: string | undefined; readonly wrong?: string | undefined };

function judgedMode(source: ts.SourceFile, at: string, node: ts.NewExpression): Judged {
    const [argument] = node.arguments ?? [];
    if (argument === undefined || !literalOrText(argument)) {
        return { wrong: `${at}: declares a failure from a value made elsewhere: ${builds}` };
    }
    const fields = ts.isObjectLiteralExpression(argument) ? fieldsOf(argument) : undefined;
    if (fields === undefined) {
        return {
            wrong: `${at}: declares a failure by position: its code, its type, its sentence and its repair are each written under their name`,
        };
    }
    const code = written(fields.get('code'));
    if (code === undefined || !codeShape.test(code)) {
        return {
            wrong: `${at}: declares a failure whose code is not written in it: a code is one text, \`<noun>.<what-failed>\``,
        };
    }
    return { code, wrong: failureFields(source, at, code, fields) };
}

// value: what one `new Mode` of a file says wrong, before its code is held against the others; the carrier's copy of
// a failure that crossed is the one made from a value elsewhere that is admitted.
function judgedHere(
    source: ts.SourceFile,
    file: string,
    at: string,
    node: ts.NewExpression,
): Judged {
    const [argument] = node.arguments ?? [];
    const around = functionsAround(node);
    if (
        around.some(answersMode) ||
        (file === carrier && argument !== undefined && !literalOrText(argument))
    ) {
        return {};
    }
    return around.length > 0
        ? { wrong: `${at}: builds a failure in a function: ${builds}` }
        : judgedMode(source, at, node);
}

// value: what the failures of a file say wrong, each code it declares kept with the file that declares it first.
function failuresOf(tree: Tree, file: string, declaredIn: Map<string, string>): readonly string[] {
    const source = sourceOf(tree, file);
    return nodesOf(source).flatMap((node) => {
        const mode = isMode(node);
        if (!mode && !answersMode(node)) {
            return [];
        }
        const at = `${file}:${String(lineOf(node))}`;
        if (!mode) {
            return [`${at}: answers a failure: ${builds}`];
        }
        const judged = judgedHere(source, file, at, node);
        const wrong = judged.wrong === undefined ? [] : [judged.wrong];
        if (judged.code === undefined || specimen(tree, file)) {
            return wrong;
        }
        const other = declaredIn.get(judged.code);
        if (other === undefined) {
            declaredIn.set(judged.code, file);
            return wrong;
        }
        return [
            ...wrong,
            `${at}: declares the failure ${judged.code}, which ${other} declares already: a sentence has one owner`,
        ];
    });
}

// value: whether a sentence is written where it is: a text, texts joined, or a template that holds written words,
// never one that is only its gaps, as the oracle's `formed` refuses a format of no written word.
function worded(node: ts.Expression): boolean {
    const at = unwrapped(node);
    if (ts.isBinaryExpression(at) && at.operatorToken.kind === ts.SyntaxKind.PlusToken) {
        return worded(at.left) && worded(at.right);
    }
    return (
        ts.isStringLiteral(at) ||
        ts.isNoSubstitutionTemplateLiteral(at) ||
        (ts.isTemplateExpression(at) &&
            [at.head.text, ...at.templateSpans.map((span) => span.literal.text)].some(
                (part) => part !== '',
            ))
    );
}

const findingType = /\bFinding\b/u;

// value: whether an object stands where a finding is written: under a type that names `Finding`, the answer of the
// nearest function that declares one, or a value declared, asserted or satisfied as one.
function aFinding(node: ts.ObjectLiteralExpression): boolean {
    for (let up: ts.Node = node.parent; !ts.isSourceFile(up); up = up.parent) {
        const annotation =
            ts.isFunctionLike(up) ||
            ts.isVariableDeclaration(up) ||
            ts.isAsExpression(up) ||
            ts.isSatisfiesExpression(up)
                ? up.type
                : undefined;
        if (annotation !== undefined) {
            return findingType.test(annotation.getText());
        }
    }
    return false;
}

// value: what a finding of a file says wrong: an object that says, standing where a finding is written.
function findingsOf(tree: Tree, file: string): readonly string[] {
    return nodesOf(sourceOf(tree, file)).flatMap((node) => {
        if (!ts.isObjectLiteralExpression(node) || !aFinding(node)) {
            return [];
        }
        if (!node.properties.map(named).includes('says')) {
            return [];
        }
        const says = node.properties.find((property) => named(property) === 'says');
        const sentence =
            says !== undefined && ts.isPropertyAssignment(says)
                ? unwrapped(says.initializer)
                : undefined;
        return sentence !== undefined &&
            (ts.isPropertyAccessExpression(sentence) || worded(sentence))
            ? []
            : [
                  `${file}:${String(lineOf(node))}: forms the sentence of a finding elsewhere: \`says\` is written where the finding is, as a text, texts joined or one template of written words, so that it is read where it is declared`,
              ];
    });
}

// invariant: a failure and a finding are written where they are declared: a failure is one `new Mode` literal with
// its code, its type, its sentence and its repair under their names, each a text, outside any function, and only the
// kernel's carrier makes one from a value made elsewhere; the sentence of a finding is written where the finding is.
export const readable: Rule = {
    check(tree) {
        const declaredIn = new Map<string, string>();
        return productFiles(tree).flatMap((file) => [
            ...failuresOf(tree, file, declaredIn),
            ...findingsOf(tree, file),
        ]);
    },
    id: 'E-06',
    name: 'a failure and a finding are written where they are declared',
    protects:
        'every sentence of the engine is read from its declaration, so a story is held to its words: a failure is one literal with its code, its type, its sentence and its repair under their names, each a text, and no function builds one; the sentence of a finding is written where the finding is',
};
