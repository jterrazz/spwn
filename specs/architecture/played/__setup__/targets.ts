import { posix } from 'node:path';

import type { Files } from '../../../__setup__/files.ts';

// value: one target of the Makefile: what it makes first, and the lines of its own recipe, each variable of one line
// written out.
type Target = { readonly first: readonly string[]; readonly recipe: string };

const runsTests =
    /\bbun test\b|route\.ts (?:guest|test)\b|\bcargo test\b|\bswift run\b|\bvitest\b|\bpnpm [^;&|]*\brun test\b|\b(?:mac-)?real\.sh\b|'(?:bun|cargo)', 'test'/u;

function spelled(makefile: string): string {
    const words = new Map(
        [...makefile.matchAll(/^(?<name>[A-Z_]+) *:?= *(?<value>.*[^\\\n])$/gmu)].map(
            ({ groups }) => [groups?.name ?? '', groups?.value ?? ''] as const,
        ),
    );
    const once = (text: string): string =>
        text.replaceAll(
            /\$\((?<name>[A-Z_]+)\)/gu,
            (whole, name: string) => words.get(name) ?? whole,
        );
    return once(once(makefile));
}

function targetsOf(makefile: string): ReadonlyMap<string, Target> {
    return new Map(
        [
            ...spelled(makefile).matchAll(
                /^(?<name>[a-z][a-z-]*):(?<first>[^=\n#]*)(?:#.*)?\n(?<recipe>(?:\t.*\n)*)/gmu,
            ),
        ].map(({ groups }) => [
            groups?.name ?? '',
            {
                first: (groups?.first ?? '').split(' ').filter((one) => one !== ''),
                recipe: groups?.recipe ?? '',
            },
        ]),
    );
}

// value: the scripts a text names, from the root or from beside the script that names them, a suite left out.
function scriptsIn(files: Files, text: string, from: string): readonly string[] {
    return [...text.matchAll(/(?<path>[\w.-]*(?:\/[\w.-]+)*\.(?:sh|ts))\b/gu)]
        .map((one) => (one.groups?.path ?? '').replace(/^\//u, ''))
        .flatMap((path) => [posix.normalize(path), posix.join(from, path)])
        .filter((path) => !path.endsWith('.test.ts') && files.read(path) !== undefined);
}

// value: whether a recipe runs tests, itself or by a script it starts, or one that script starts; what a program of
// TypeScript imports is not started, so it is not followed.
function reachesTests(files: Files, recipe: string): boolean {
    const seen = new Set<string>();
    const left = [{ followed: true, from: '.', text: recipe }];
    for (let one = left.pop(); one !== undefined; one = left.pop()) {
        if (runsTests.test(one.text)) {
            return true;
        }
        const named = one.followed ? scriptsIn(files, one.text, one.from) : [];
        for (const path of named.filter((name) => !seen.has(name))) {
            seen.add(path);
            const text = (files.read(path) ?? '').replaceAll(/^\s*(?:#|\/\/).*$/gmu, '');
            left.push({ followed: path.endsWith('.sh'), from: posix.dirname(path), text });
        }
    }
    return false;
}

// value: the targets that run tests, by their own recipe or by a script, and that no job makes, alone or first for another.
export function unmade(files: Files, asked: readonly string[]): readonly string[] {
    const targets = targetsOf(files.read('Makefile') ?? '');
    const made = new Set(asked);
    for (const name of made) {
        for (const first of targets.get(name)?.first ?? []) {
            made.add(first);
        }
    }
    return [...targets]
        .filter(([name, { recipe }]) => !made.has(name) && reachesTests(files, recipe))
        .map(([name]) => name);
}
