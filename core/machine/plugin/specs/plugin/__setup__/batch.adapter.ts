import type { Ran } from '../../../../../extension/machine.ts';

// value: the version Homebrew holds a formula at: 1.0, but Node, whose real one plugins count from (2026-12-23).
export function stable(name: string): string {
    return name === 'node' ? '26.3.1' : '1.0';
}

// value: the probes a plan asks in one run of the shell, each in the words it asks it alone; none for any other run.
export function probesIn(argv: readonly string[]): readonly (readonly string[])[] | undefined {
    const [program, flag, line = '', , ...asked] = argv;
    if (program !== '/bin/sh' || flag !== '-c' || !line.startsWith('while [ "$#" -gt 1 ]; do\n')) {
        return undefined;
    }
    return asked.flatMap((looked, at) => {
        const kind = asked[at - 1];
        if (at % 2 === 0) {
            return [];
        }
        const alone =
            { home: 'test -e "$HOME/$1"', path: 'test -e "$1"' }[kind ?? ''] ?? 'command -v "$1"';
        return [['/bin/sh', '-c', alone, 'sh', looked]];
    });
}

// value: what apt and Homebrew answer of several names asked in one read: the one package of each very name, apt at
// the version its archive holds (1.0 unless `archive` says otherwise), Homebrew at 1.0; a name `unknown` names fails
// the read whole, as both managers fail it.
export function batchAnswers(
    state: { readonly archive: ReadonlyMap<string, string>; readonly unknown: ReadonlySet<string> },
    argv: readonly string[],
): Ran | undefined {
    const line = argv.join(' ');
    const apt =
        /^apt-cache (?:-o \S+ -o \S+ )?show --no-all-versions (?<names>\S+(?: \S+)+)$/u.exec(line);
    const brew = /^brew info --(?<kind>cask|formula) --json=v2 (?<names>\S+(?: \S+)+)$/u.exec(line);
    const names = (apt ?? brew)?.groups?.names?.split(' ');
    if (names === undefined) {
        return undefined;
    }
    if (names.some((name) => state.unknown.has(name))) {
        return { exit: 100, output: '' };
    }
    if (apt !== null) {
        return {
            exit: 0,
            output: names
                .map((name) => `Package: ${name}\nVersion: ${state.archive.get(name) ?? '1.0'}\n\n`)
                .join(''),
        };
    }
    const listed = names.map((name) =>
        brew?.groups?.kind === 'cask'
            ? `{"token":"${name}","full_token":"${name}","version":"2.0"}`
            : `{"name":"${name}","full_name":"${name}","versions":{"stable":"${stable(name)}"}}`,
    );
    return brew?.groups?.kind === 'cask'
        ? { exit: 0, output: `{"formulae":[],"casks":[${listed.join(',')}]}\n` }
        : { exit: 0, output: `{"formulae":[${listed.join(',')}],"casks":[]}\n` };
}
