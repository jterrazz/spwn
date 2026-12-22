import type { Ran } from '../../../../../extension/machine.ts';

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
        if (kind === 'path') {
            return [['test', '-e', looked]];
        }
        const alone = kind === 'home' ? 'test -e "$HOME/$1"' : 'command -v "$1"';
        return [['/bin/sh', '-c', alone, 'sh', looked]];
    });
}

// value: what dpkg-query answers of several packages asked in one read: each it holds, at 1.0, and a failure when it
// misses one.
export function severalHeld(
    held: ReadonlySet<string>,
    argv: readonly string[],
): Ran | undefined {
    const [program, verb, shown, ...names] = argv;
    if (program !== 'dpkg-query' || verb !== '--show' || !/Package.*Version/u.test(shown ?? '')) {
        return undefined;
    }
    const found = names.filter((name) => held.has(`apt:${name}`));
    return {
        exit: found.length === names.length ? 0 : 1,
        output: found.map((name) => `${name}\t1.0\n`).join(''),
    };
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
                .map((name) => `Package: ${name}\nVersion: ${state.archive.get(name) ?? '1.0'}\n`)
                .join('\n'),
        };
    }
    const listed = names.map((name) =>
        brew?.groups?.kind === 'cask'
            ? `{"token":"${name}","full_token":"${name}","version":"2.0"}`
            : `{"name":"${name}","full_name":"${name}","versions":{"stable":"1.0"}}`,
    );
    return brew?.groups?.kind === 'cask'
        ? { exit: 0, output: `{"formulae":[],"casks":[${listed.join(',')}]}\n` }
        : { exit: 0, output: `{"formulae":[${listed.join(',')}],"casks":[]}\n` };
}
