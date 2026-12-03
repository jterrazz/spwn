import { join } from 'node:path';

// value: one call as its brick's contract declares it, read as a value: where it is declared (`<file>#<export>`), its
// name, its mark, whether a paired Mac may ask it, whether it judges a path of the Mac that answers by its `here`,
// whether it says what it destroys by its `confirm` and what that `confirm` is, and the inputs it takes, each with
// whether it is marked a path.
export type Declared = {
    readonly at: string;
    readonly confirm: string;
    readonly far: boolean;
    readonly here: boolean;
    readonly inputs: Readonly<Record<string, { readonly path: boolean }>>;
    readonly mark: string;
    readonly name: string;
};

// value: what the rules of the declarations judge: every call the contracts declare, and the calls each rule lets
// stand with the reason written beside it.
export type Program = {
    readonly calls: readonly Declared[];
    readonly notAPlace: Readonly<Record<string, string>>;
    readonly readsThough: Readonly<Record<string, string>>;
};

// value: one border of the declarations, as the oracle numbers it, judged over the values of the contracts.
export type DeclaredRule = {
    readonly check: (program: Program) => readonly string[];
    readonly id: string;
    readonly name: string;
    readonly protects: string;
};

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function inputsOf(value: unknown): Declared['inputs'] {
    if (!isRecord(value)) {
        return {};
    }
    return Object.fromEntries(
        Object.entries(value).map(([name, input]) => [
            name,
            { path: isRecord(input) && input.path === true },
        ]),
    );
}

// value: a value read as a call's declaration when it has a name, inputs and the documents it answers; anything else
// a contract exports is no call.
export function declaredOf(value: unknown, at: string): Declared | undefined {
    if (!isRecord(value) || typeof value.name !== 'string' || !isRecord(value.inputs)) {
        return undefined;
    }
    if (!('answers' in value) || !('errors' in value)) {
        return undefined;
    }
    return {
        at,
        confirm: typeof value.confirm,
        far: value.far === true,
        here: typeof value.here === 'function',
        inputs: inputsOf(value.inputs),
        mark: typeof value.mark === 'string' ? value.mark : '',
        name: value.name,
    };
}

// value: where a brick declares its calls: the `contract/` of every brick of the three zones that hold them.
const contracts = new Bun.Glob('{core,extensions,primitives}/**/contract/**/*.ts');

function isProof(file: string): boolean {
    return file.includes('/specs/') || file.includes('__tests__') || file.endsWith('.test.ts');
}

// value: every call the contracts of the tree declare, each once, in the order of its name.
export async function declaredIn(root: string): Promise<readonly Declared[]> {
    const read: Declared[] = [];
    const files = [...contracts.scanSync(root)].filter((file) => !isProof(file)).toSorted();
    for (const file of files) {
        const exported: unknown = await import(join(root, file));
        for (const [name, value] of Object.entries(isRecord(exported) ? exported : {})) {
            const declared = declaredOf(value, `${file}#${name}`);
            if (declared !== undefined) {
                read.push(declared);
            }
        }
    }
    return read.toSorted((one, other) => one.name.localeCompare(other.name));
}

// value: the verb of a call, the words after its brick's name.
export function verbOf(name: string): string {
    const dot = name.indexOf('.');
    return dot === -1 ? '' : name.slice(dot + 1);
}

// value: the names a rule lets stand that no call it judges still needs, in their order, each said as stale.
export function stale(
    written: { readonly file: string; readonly names: Readonly<Record<string, string>> },
    calls: readonly Declared[],
    needs: (call: Declared) => boolean,
    what: string,
): readonly string[] {
    const needed = new Set(calls.filter((call) => needs(call)).map((call) => call.name));
    const present = new Set(calls.map((call) => call.name));
    return Object.keys(written.names)
        .toSorted()
        .filter((name) => !needed.has(name) && present.has(name))
        .map((name) => `${written.file}: exempts ${name}, which is no ${what}: remove its line`);
}
