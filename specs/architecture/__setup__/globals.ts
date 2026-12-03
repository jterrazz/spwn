import ts from 'typescript';

// value: the globals of the runtime a file reaches the world through, by value; the objects among them are read with
// the member they are asked for.
const worldly = new Set([
    'Bun',
    'Date',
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

// value: the global an identifier reaches and the expression that holds it, `globalThis.x` standing for `x`.
function globalOf(node: ts.Identifier): { readonly holder: ts.Expression; readonly name: string } {
    const { parent } = node;
    return node.text === 'globalThis' &&
        ts.isPropertyAccessExpression(parent) &&
        parent.expression === node
        ? { holder: parent, name: parent.name.text }
        : { holder: node, name: node.text };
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
