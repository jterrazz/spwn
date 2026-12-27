import { join } from 'node:path';

// value: one input of a call: whether its declaration marks it a path, and, when the extension's command offers it,
// the noun whose list it names (`of`) and the kind of value it takes (`takes`).
export type Taken = {
    readonly of?: string;
    readonly path: boolean;
    readonly takes?: string;
};

// value: one call as its brick's contract declares it, read as a value: where it is declared (`<file>#<export>`), its
// name, its mark, whether a paired Mac may ask it, by its declaration or by the command its extension carries, whether
// it judges a path of the Mac that answers by its `here`, whether it says what it destroys by its `confirm` and what
// that `confirm` is, and the inputs it takes, its declaration's and its command's.
export type Declared = {
    readonly at: string;
    readonly confirm: string;
    readonly far: boolean;
    readonly here: boolean;
    readonly inputs: Readonly<Record<string, Taken>>;
    readonly mark: string;
    readonly name: string;
};

// value: one command an extension carries, read as a value: the call it commands, whether a paired Mac may ask it,
// and the inputs it offers.
export type Commanded = {
    readonly call: string;
    readonly far: boolean;
    readonly inputs: readonly {
        readonly name: string;
        readonly of?: string;
        readonly takes?: string;
    }[];
};

// value: a module as it was loaded: the file it is, from the root, and what it exports.
export type Loaded = {
    readonly exported: unknown;
    readonly file: string;
};

// value: what the rules of the declarations judge: every call the contracts declare, and the calls each rule lets
// stand with the reason written beside it.
export type Program = {
    readonly calls: readonly Declared[];
    readonly notAPlace: Readonly<Record<string, string>>;
    readonly readsThough: Readonly<Record<string, string>>;
    readonly unplanned: Readonly<Record<string, string>>;
};

// value: one border of the declarations, judged over the values of the contracts.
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

function textOf(value: unknown): string | undefined {
    return typeof value === 'string' ? value : undefined;
}

function listOf(value: unknown): readonly unknown[] {
    return Array.isArray(value) ? value : [];
}

function commandOf(value: unknown): Commanded | undefined {
    if (!isRecord(value) || typeof value.call !== 'string') {
        return undefined;
    }
    return {
        call: value.call,
        far: value.far === true,
        inputs: listOf(value.inputs)
            .filter(isRecord)
            .map((input) => {
                const of = textOf(input.of);
                const takes = textOf(input.takes);
                return {
                    name: textOf(input.name) ?? '',
                    ...(of === undefined ? {} : { of }),
                    ...(takes === undefined ? {} : { takes }),
                };
            }),
    };
}

// invariant: an extension's commands are the one each written call carries and the ones it lists for the calls it
// owes, as the engine reads them (`packages/core/engine/host/calls.ts`, `commandsOf`).
export function commandsIn(extension: unknown): readonly Commanded[] {
    if (!isRecord(extension)) {
        return [];
    }
    const carried = listOf(extension.calls).map((call) =>
        typeof call === 'function' && 'command' in call ? call.command : undefined,
    );
    return [...carried, ...listOf(extension.commands)].flatMap((value) => {
        const command = commandOf(value);
        return command === undefined ? [] : [command];
    });
}

// invariant: a call is far when its declaration says so or a command of its extension does, as the engine makes it
// far (`packages/core/engine/host/calls.ts`, `metaOf`); the inputs a command offers are read beside its declaration's.
function commanded(call: Declared, commands: readonly Commanded[]): Declared {
    const own = commands.filter((command) => command.call === call.name);
    const inputs: Record<string, Taken> = { ...call.inputs };
    for (const input of own.flatMap((command) => command.inputs)) {
        inputs[input.name] = {
            ...inputs[input.name],
            path: inputs[input.name]?.path ?? false,
            ...(input.of === undefined ? {} : { of: input.of }),
            ...(input.takes === undefined ? {} : { takes: input.takes }),
        };
    }
    return { ...call, far: call.far || own.some((command) => command.far), inputs };
}

// value: every call the contracts loaded declare, each read with the commands the extensions carry for it, in the
// order of its name.
export function declaredFrom(
    contracts: readonly Loaded[],
    extensions: readonly unknown[],
): readonly Declared[] {
    const commands = extensions.flatMap((extension) => commandsIn(extension));
    const read = contracts.flatMap(({ exported, file }) =>
        Object.entries(isRecord(exported) ? exported : {}).flatMap(([name, value]) => {
            const declared = declaredOf(value, `${file}#${name}`);
            return declared === undefined ? [] : [commanded(declared, commands)];
        }),
    );
    return read.toSorted((one, other) => one.name.localeCompare(other.name));
}

// value: where a brick declares its calls: the `contract/` of every brick of the three zones that hold them.
const contracts = new Bun.Glob('packages/{core,extensions,primitives}/**/contract/**/*.ts');

// value: where an extension is made: its root file, whose exported function with no argument returns it.
const extensions = new Bun.Glob('packages/extensions/*/*/extension.ts');

function isProof(file: string): boolean {
    return file.includes('/specs/') || file.includes('__tests__') || file.endsWith('.test.ts');
}

// value: every extension of the tree, made by the function its root file exports.
export async function extensionsIn(root: string): Promise<readonly unknown[]> {
    const made: unknown[] = [];
    for (const file of [...extensions.scanSync(root)].toSorted()) {
        const exported: unknown = await import(join(root, file));
        for (const value of Object.values(isRecord(exported) ? exported : {})) {
            if (typeof value === 'function' && value.length === 0) {
                const extension: unknown = Reflect.apply(value, undefined, []);
                made.push(extension);
            }
        }
    }
    return made;
}

// value: every call the contracts of the tree declare, each once, read with its extension's command.
export async function declaredIn(root: string): Promise<readonly Declared[]> {
    const loaded: Loaded[] = [];
    const files = [...contracts.scanSync(root)].filter((file) => !isProof(file)).toSorted();
    for (const file of files) {
        loaded.push({ exported: await import(join(root, file)), file });
    }
    return declaredFrom(loaded, await extensionsIn(root));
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
