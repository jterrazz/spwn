import ts from 'typescript';

// value: the globals of the runtime a file reaches the world through, by value; the objects among them are read with
// the member they are asked for.
const worldly = new Set([
    'Atomics',
    'Bun',
    'Date',
    'EventSource',
    'FinalizationRegistry',
    'Function',
    'Intl',
    'ReadableStream',
    'Temporal',
    'TransformStream',
    'WeakRef',
    'WebSocket',
    'Worker',
    'WritableStream',
    'clearImmediate',
    'clearInterval',
    'clearTimeout',
    'crypto',
    'eval',
    'fetch',
    'navigator',
    'performance',
    'process',
    'setImmediate',
    'setInterval',
    'setTimeout',
]);

const objects = new Set(['Bun', 'Math', 'module', 'process']);

// value: the globals the doors judge by name, which may be reached by nothing but a dotted name.
const guarded = new Set(['Bun', 'global', 'globalThis', 'module', 'process', 'self']);

// value: the forms of `import.meta` that name the module itself and read nothing of the world.
export const metaNames: ReadonlySet<string> = new Set([
    'dir',
    'dirname',
    'file',
    'filename',
    'path',
    'url',
]);

export function inType(node: ts.Node): boolean {
    for (let up: ts.Node | undefined = node.parent; up !== undefined; up = up.parent) {
        if (ts.isTypeNode(up)) {
            return true;
        }
    }
    return false;
}

// value: how an expression is reached from where it stands: by a dotted name, by a key, destructured, or as a value.
export function formOf(holder: ts.Expression): string {
    const up = holder.parent;
    if (ts.isPropertyAccessExpression(up) && up.expression === holder) {
        return `.${up.name.text}`;
    }
    if (ts.isElementAccessExpression(up) && up.expression === holder) {
        return ' by a key';
    }
    const destructured =
        ts.isVariableDeclaration(up) && up.initializer === holder && !ts.isIdentifier(up.name);
    return destructured ? ' destructured' : ' as a value';
}

type Bound = { readonly has: (name: string) => boolean };

function unjudged(node: ts.Identifier, bound: Bound): boolean {
    const aName =
        !ts.isShorthandPropertyAssignment(node.parent) && Reflect.get(node.parent, 'name') === node;
    return aName || inType(node) || bound.has(node.text);
}

// value: the names the global object is reached by, each of which holds itself and every other global.
const roots = new Set(['global', 'globalThis', 'self']);

// value: whether an expression is the global object, by any chain of its names.
export function globalObject(node: ts.Expression): boolean {
    if (ts.isIdentifier(node)) {
        return roots.has(node.text);
    }
    return (
        ts.isPropertyAccessExpression(node) &&
        roots.has(node.name.text) &&
        globalObject(node.expression)
    );
}

// value: the expression past every name of the global object a chain opens with, at any depth: `globalThis.self.x` is
// `x`, held by the access that names it.
export function peeled(node: ts.Expression): ts.Expression {
    let held = node;
    for (
        let up = held.parent;
        ts.isPropertyAccessExpression(up) && up.expression === held && roots.has(nameOf(held));
        up = held.parent
    ) {
        held = up;
    }
    return held;
}

function nameOf(node: ts.Expression): string {
    if (ts.isIdentifier(node)) {
        return node.text;
    }
    return ts.isPropertyAccessExpression(node) ? node.name.text : '';
}

// value: the global an identifier reaches and the expression that holds it, every name of the global object before it
// peeled: `globalThis.globalThis.x` stands for `x`.
function globalOf(node: ts.Identifier): { readonly holder: ts.Expression; readonly name: string } {
    const holder = peeled(node);
    return { holder, name: nameOf(holder) };
}

// invariant: a global the doors judge is read by its dotted name alone; reached by a key, destructured or held as a
// value, it is said as such, so that no form of reaching it goes unseen. `globalThis.x` is `x`. A name the file
// imports is no global.
export function globalReached(node: ts.Identifier, bound: Bound): string | undefined {
    if (unjudged(node, bound)) {
        return undefined;
    }
    const { holder, name } = globalOf(node);
    const form = guarded.has(name) || objects.has(name) ? formOf(holder) : '';
    if (form.startsWith('.') || guarded.has(name)) {
        return `${name}${form}`;
    }
    return worldly.has(name) ? name : undefined;
}
