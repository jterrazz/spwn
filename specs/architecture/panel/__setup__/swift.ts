import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { statusOf } from '../../../../packages/core/engine/engine/contract/status.ts';
import { list } from '../../../../packages/core/engine/findings/contract/findings.ts';
import { describe as described } from '../../../../packages/core/kernel/schema/schema.ts';
import type { Shape } from '../../../../packages/core/kernel/schema/shape.ts';
import { read } from '../../../../packages/core/machine/overview/contract/overview.ts';

// value: a source file of the menu bar's panel, by its name.
export function sourceOf(file: string): string {
    const panel = '../../../../apps/desktop/native/macos/menubar/sources/panel/';
    return readFileSync(fileURLToPath(new URL(`${panel}${file}`, import.meta.url)), 'utf8');
}

// value: what the engine's contract says of each answer the panel reads, by the name the panel gives it.
export const answers: ReadonlyMap<string, Shape> = new Map([
    ['Needs', described(list.answers)],
    ['Overview', described(read.answers)],
    ['Status', described(statusOf.answers)],
]);

// value: the form of a document as both sides are compared by: a value, a list or a map of one form, or the words of an
// object, each with its own.
export type Form = 'value' | { readonly [word: string]: Form };

function literal(text: string): Form {
    let rest = text.trim();
    const eat = (word: string): boolean => {
        if (!rest.startsWith(word)) {
            return false;
        }
        rest = rest.slice(word.length).trimStart();
        return true;
    };
    const need = (word: string): void => {
        if (!eat(word)) {
            throw new Error(`the panel's shape is not read at: ${rest.slice(0, 40)}`);
        }
    };
    const formed = (): Form => {
        if (eat('.value')) {
            return 'value';
        }
        for (const kind of ['list', 'map']) {
            if (eat(`.${kind}(`)) {
                const held = formed();
                need(')');
                return { [kind]: held };
            }
        }
        need('.object([');
        const words: Record<string, Form> = {};
        while (!eat(']')) {
            const key = /^"(?<key>\w+)":\s*/u.exec(rest);
            need(key?.[0].trimEnd() ?? '"');
            words[key?.groups?.key ?? ''] = formed();
            eat(',');
        }
        need(')');
        return { object: words };
    };
    return formed();
}

function blockOf(source: string, name: string): string {
    const [, after] = source.split(`struct ${name}: Decodable {`);
    if (after === undefined) {
        throw new Error(`the panel declares no document ${name}`);
    }
    return after.split('\n}\n')[0] ?? '';
}

// value: the shape a document of the panel is held to, read from its Swift source.
export function shapeOf(source: string, name: string): Form {
    const [, shape] = blockOf(source, name).split('static let shape = Shape');
    return literal(shape ?? '');
}

// value: the words a document of the panel cannot be read without: each it declares with no `?`, but its lists, which
// it reads as empty when they are left out.
export function neededBy(source: string, name: string): readonly string[] {
    return [...blockOf(source, name).matchAll(/^ {4}let (?<word>\w+): (?<type>.+)$/gmu)]
        .filter(({ groups }) => !/[?]$|^\[/u.test(groups?.type ?? '?'))
        .map(({ groups }) => groups?.word ?? '');
}

export function formOf(shape: Shape): Form {
    if (shape.form === 'object') {
        return {
            object: Object.fromEntries(shape.fields.map((one) => [one.key, formOf(one.shape)])),
        };
    }
    return shape.of === null ? 'value' : { [shape.form]: formOf(shape.of) };
}
