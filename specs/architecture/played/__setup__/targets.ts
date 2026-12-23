// value: one target of the Makefile: what it makes first, and the lines of its own recipe, each variable of one line
// written out.
type Target = { readonly first: readonly string[]; readonly recipe: string };

const runsTests =
    /\bbun test\b|route\.ts (?:guest|test)\b|\bcargo test\b|\bswift run\b|\bvitest\b|\bpnpm [^;&|]*\brun test\b|\b(?:mac-)?real\.sh\b/u;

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

// value: the targets that run tests by their own recipe and that no job makes, alone or first for another.
export function unmade(makefile: string, asked: readonly string[]): readonly string[] {
    const targets = targetsOf(makefile);
    const made = new Set(asked);
    for (const name of made) {
        for (const first of targets.get(name)?.first ?? []) {
            made.add(first);
        }
    }
    return [...targets]
        .filter(([name, { recipe }]) => !made.has(name) && runsTests.test(recipe))
        .map(([name]) => name);
}
