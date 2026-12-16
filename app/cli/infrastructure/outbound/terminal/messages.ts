import type { Message } from '../../../application/gateway/output.ts';

// value: the slots of a sentence that stand for the name the program answers to and for the name of its app.
const programSlot = '{program}';
const appSlot = '{app}';

function entries(declared: unknown, key: string): readonly unknown[] {
    if (typeof declared !== 'object' || declared === null) {
        return [];
    }
    const held: unknown = Reflect.get(declared, key);
    return Array.isArray(held) ? held : [];
}

function text(entry: unknown, key: string): string {
    const held: unknown =
        typeof entry === 'object' && entry !== null ? Reflect.get(entry, key) : undefined;
    return typeof held === 'string' ? held : '';
}

function whole(entry: unknown, key: string): number {
    const held: unknown =
        typeof entry === 'object' && entry !== null ? Reflect.get(entry, key) : undefined;
    return typeof held === 'number' ? held : 0;
}

// value: the sentences the command line says by itself and the words it draws inside them, read from its one list,
// `messages.yaml`, by their id, with the repair one writes apart, the slot `{program}` filled with the name the program answers to and `{app}` with the
// name of its app, both its channel's. A word exits with nothing of its own.
export function messages(
    declared: unknown,
    names: { readonly app: string; readonly program: string },
): Readonly<Record<string, Message>> {
    const said: Record<string, Message> = {};
    for (const entry of [...entries(declared, 'messages'), ...entries(declared, 'words')]) {
        const id = text(entry, 'id');
        const filled = (key: string): string =>
            text(entry, key).replaceAll(programSlot, names.program).replaceAll(appSlot, names.app);
        const repair = filled('repair');
        said[id] = {
            exit: whole(entry, 'exit'),
            id,
            ...(repair === '' ? {} : { repair }),
            says: filled('says'),
        };
    }
    return said;
}

export { entries, text };
