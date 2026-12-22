import type { Grounds } from '@spwn/core';
import type { Extension } from '@spwn/core/extension';
import { previewUnread, unfollowed } from '@spwn/core/machine/machine/contract/modes';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { declared } from '../../declared.ts';
import { extensions } from '../../extensions.ts';

// value: the codes of the engine the window tells apart after a create: a machine that exists all the same, and a
// preview the engine no longer holds.
export const createFile = fileURLToPath(
    new URL(
        '../../../desktop/src/infrastructure/outbound/engine/fleet/create.generated.json',
        import.meta.url,
    ),
);

export function emitCreate(): string {
    return `${JSON.stringify({ unfollowed: unfollowed.code, unread: previewUnread.code }, null, 4)}\n`;
}

// value: the two modules the window imports in place of a read of the program, which `make generate` writes.
export const questionsFile = fileURLToPath(
    new URL('../../../desktop/src/composition/questions.generated.ts', import.meta.url),
);
export const contributionsFile = fileURLToPath(
    new URL('../../../desktop/src/composition/contributions.generated.ts', import.meta.url),
);

// value: the folder of the core, whose bricks declare the questions of their calls in their `brick.yaml`.
const core = fileURLToPath(new URL('../../../../core', import.meta.url));

// value: what a call that asks says before it runs, as a declaration writes it.
export type Asking = { readonly detail: string; readonly loses: string; readonly title: string };

// value: what an extension contributes to the window, as the window's gateway reads it.
export type Contributed = {
    readonly checks: readonly string[];
    readonly histories: readonly string[];
    readonly listed?: { readonly icon: string; readonly order: number };
    readonly name: string;
    readonly outline: boolean;
    readonly space: string;
    readonly title: string;
};

function isAsking(value: unknown): value is Asking {
    return (
        typeof value === 'object' &&
        value !== null &&
        ['detail', 'loses', 'title'].every((key) => typeof Reflect.get(value, key) === 'string')
    );
}

// value: every `brick.yaml` below a folder, by its path: no link is followed and no `node_modules` entered.
function brickFiles(folder: string): readonly string[] {
    return readdirSync(folder, { withFileTypes: true })
        .flatMap((entry): readonly string[] => {
            const path = join(folder, entry.name);
            if (entry.isDirectory() && entry.name !== 'node_modules') {
                return brickFiles(path);
            }
            return entry.isFile() && entry.name === 'brick.yaml' ? [path] : [];
        })
        .toSorted();
}

// value: the questions a brick of the core declares under `publishes.questions`, by the name of the call.
function brickQuestions(path: string): readonly (readonly [string, Asking])[] {
    const parsed: unknown = Bun.YAML.parse(readFileSync(path, 'utf8'));
    const publishes: unknown =
        typeof parsed === 'object' && parsed !== null
            ? Reflect.get(parsed, 'publishes')
            : undefined;
    const questions: unknown =
        typeof publishes === 'object' && publishes !== null
            ? Reflect.get(publishes, 'questions')
            : undefined;
    if (typeof questions !== 'object' || questions === null) {
        return [];
    }
    return Object.entries(questions).filter((pair): pair is [string, Asking] => isAsking(pair[1]));
}

// value: the questions an extension's commands say, by the name of the call, its written calls' and its owed ones'.
function extensionQuestions(extension: Extension): readonly (readonly [string, Asking])[] {
    const commands = [
        ...(extension.calls ?? []).map((call) => call.command),
        ...(extension.commands ?? []),
    ];
    return commands.flatMap((command) =>
        command?.question === undefined ? [] : [[command.call, { ...command.question }] as const],
    );
}

// invariant: the questions the window says are the program's: the ones its extensions' commands say and the ones its
// core bricks declare, of the calls the program declares alone, in the order of their names; a face writes none.
export function programQuestions(kernel: Grounds['kernel']): Readonly<Record<string, Asking>> {
    const calls = new Set(declared(kernel).map((handler) => handler.meta().name));
    const pairs = [
        ...brickFiles(core).flatMap((path) => brickQuestions(path)),
        ...extensions.flatMap((extension) => extensionQuestions(extension)),
    ].filter(([call]) => calls.has(call));
    return Object.fromEntries(pairs.toSorted(([one], [other]) => (one < other ? -1 : 1)));
}

// value: what the extensions of the program's list contribute, in its order.
export function programContributions(): readonly Contributed[] {
    return extensions.flatMap((extension) =>
        extension.space === undefined ? [] : [contributed(extension, extension.space)],
    );
}

function checksOf(extension: Extension): readonly string[] {
    const outlined = extension.outline;
    return outlined === undefined
        ? (extension.checks ?? []).map((check) => check.name)
        : [...(outlined.checks ?? [])];
}

// invariant: an extension contributes the names of the checks and the histories it declares, which an engine answers;
// its name; whether it is an outline; the icon and the order of its first page, when it lists one; the space it adds
// to; and the title of its entry, the first page an outline declares, or its name with its first letter raised, as the
// oracle wrote them (`skeleton_test.go:510`).
function contributed(extension: Extension, space: string): Contributed {
    const outlined = extension.outline;
    const pages = outlined === undefined ? (extension.pages ?? []) : (outlined.pages ?? []);
    const first = pages[0];
    return {
        checks: checksOf(extension),
        histories: (extension.histories ?? []).map((history) => history.name),
        ...(first === undefined ? {} : { listed: { icon: first.icon, order: first.order } }),
        name: extension.name,
        outline: outlined !== undefined,
        space,
        title:
            outlined?.pages?.[0]?.title ??
            `${extension.name.slice(0, 1).toUpperCase()}${extension.name.slice(1)}`,
    };
}

// invariant: a text is written as the formatter writes it, in single quotes, or in double quotes when it holds one; a
// text holding a backslash, a control character or a line's end is refused, since its written string would say
// another text than it.
function quoted(text: string): string {
    if (/[\\\p{Cc}\p{Zl}\p{Zp}]/u.test(text)) {
        throw new Error(`a text the window is handed holds an escape: ${JSON.stringify(text)}`);
    }
    return text.includes("'") ? `"${text.replaceAll('"', String.raw`\"`)}"` : `'${text}'`;
}

export function emitQuestions(questions: Readonly<Record<string, Asking>>): string {
    const names = Object.keys(questions).toSorted();
    return [
        "import type { Question } from '@spwn/core/extension/display';",
        '',
        '/** The question each call that asks says before it runs, by the name of the call; written by `make generate` from the declarations. */',
        'export const questions: Readonly<Record<string, Question>> = {',
        ...names.flatMap((name) => {
            const asked = questions[name];
            return asked === undefined
                ? []
                : [
                      `    '${name}': {`,
                      `        detail: ${quoted(asked.detail)},`,
                      `        loses: ${quoted(asked.loses)},`,
                      `        title: ${quoted(asked.title)},`,
                      '    },',
                  ];
        }),
        '};',
        '',
    ].join('\n');
}

function quotedList(list: readonly string[]): string {
    return `[${list.map((one) => `'${one}'`).join(', ')}]`;
}

export function emitContributions(contributions: readonly Contributed[]): string {
    return [
        "import type { Contribution } from '../application/gateway/engine.ts';",
        '',
        '/** Every extension of the program, in its order, with the names it declares that an engine answers, the space it adds to and the title of its entry; written by `make generate` from the list of the program. */',
        'export const contributions: readonly Contribution[] = [',
        ...contributions.flatMap((one) => [
            '    {',
            `        checks: ${quotedList(one.checks)},`,
            `        histories: ${quotedList(one.histories)},`,
            ...(one.listed === undefined
                ? []
                : [
                      `        listed: { icon: '${one.listed.icon}', order: ${String(one.listed.order)} },`,
                  ]),
            `        name: '${one.name}',`,
            `        outline: ${String(one.outline)},`,
            `        space: '${one.space}',`,
            `        title: '${one.title}',`,
            '    },',
        ]),
        '];',
        '',
    ].join('\n');
}
