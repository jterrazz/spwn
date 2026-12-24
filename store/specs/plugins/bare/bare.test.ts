import { arms, lacking } from './__setup__/brought.ts';
import { programsOf } from './__setup__/shell.ts';
import { closureOf, plugins, samplesOf, scriptsOf, startedOf, textOf } from './__setup__/store.ts';

// value: what the installers of other makers call beside a bare Ubuntu's own programs, read in each on 2026-12-23. An
// address that is not here is red: its script is read first, and what it calls is written here.
const makers: ReadonlyMap<string, readonly string[]> = new Map([
    ['https://astral.sh/uv/install.sh', ['curl']],
    ['https://bun.sh/install', ['curl', 'unzip']],
    ['https://claude.ai/install.sh', ['curl']],
    ['https://mise.run', ['curl']],
    ['https://raw.githubusercontent.com/rtk-ai/rtk/refs/heads/master/install.sh', ['curl']],
    ['https://starship.rs/install.sh', ['curl']],
    ['https://raw.githubusercontent.com/ohmyzsh/ohmyzsh/master/tools/install.sh', ['git', 'zsh']],
]);

// value: the checks a person reads on a Mac alone, whose programs macOS ships.
const onMac = new Set(['csrutil', 'fdesetup', 'spctl']);

// value: the programs a plugin takes from another way of the machine, and what its script says when it is not there.
const asked: ReadonlyMap<string, readonly string[]> = new Map([
    ['hyperframes-chrome', ['hyperframes']],
    ['qmd', ['mise']],
]);

// value: a script with the tests of the tools of the roles taken out: each role is read with its own.
function alone(text: string): string {
    let left = text;
    for (const arm of arms.values()) {
        left = left.replace(arm, ' : ');
    }
    return left;
}

function calledBy(name: string): ReadonlySet<string> {
    const scripts = scriptsOf(name);
    const texts = [...scripts.map((one) => alone(textOf(name, one))), ...samplesOf(name)];
    const addresses = scripts.flatMap((one) => [
        ...(one.url === undefined ? [] : [one.url]),
        ...[...textOf(name, one).matchAll(/https:\/\/[^\s"']+/gu)].map(([address]) => address),
    ]);
    const { app, checks = [] } = plugins.get(name) ?? {};
    const linux = app?.prefer?.linux;
    const ways = Object.entries(app?.install ?? {}).filter(
        ([way]) => linux === undefined || way === linux,
    );
    const node = ways.some(([, value]) => String(value).startsWith('npm:')) ? ['node'] : [];
    return new Set([
        ...texts.flatMap((text) => [...programsOf(text)]),
        ...addresses.flatMap((address) => makers.get(address) ?? []),
        ...checks.flatMap((one) => one.read?.[0] ?? []).filter((one) => !onMac.has(one)),
        ...startedOf(name),
        ...node,
    ]);
}

describe('bare', () => {
    // invariant: a machine that has just been made runs every plugin of the store: a program a script, a sample, a
    // check or a coding agent calls is the system's own, or comes with a plugin that the one that calls it requires.
    test.each([...plugins.keys()])('%s calls no program that nothing brings', (name) => {
        // Given - the programs it calls, those of the system and those of the plugins it requires
        const own = asked.get(name) ?? [];
        const missing = lacking(calledBy(name), closureOf([name])).filter(
            (one) => !own.includes(one),
        );

        // Then - none is left out
        expect(missing).toStrictEqual([]);
    });

    // invariant: the script of another maker is read by a person before the store runs it on a bare machine.
    test('each installer of another maker was read', () => {
        // Given - every address the store runs a script of
        const addresses = [...plugins.keys()].flatMap((name) =>
            scriptsOf(name).flatMap((one) => (one.url === undefined ? [] : [one.url])),
        );
        const piped = [...plugins.keys()].flatMap((name) =>
            scriptsOf(name).flatMap((one) =>
                [
                    ...textOf(name, one).matchAll(
                        /(?<address>https:\/\/\S+)[^\n]*\|\s*(?:\S+=\S+ )*(?:ba|z)?sh\b/gu,
                    ),
                ].map(({ groups }) => groups?.address ?? ''),
            ),
        );

        // Then - what each calls is written here
        expect([...addresses, ...piped].filter((one) => !makers.has(one))).toStrictEqual([]);
    });

    // invariant: the reading finds a program wherever a script calls one, and takes no data, pattern or path for one.
    test('a script is read as a shell reads it', () => {
        // Given - a script with each way of writing a command
        const script = [
            'set -eu',
            'export A=1 B="$(first --x | second)"',
            'run() { home="$1"; shift; env -i HOME="$home" timeout -k 2 40 "$@" < /dev/null 2> /dev/null; }',
            'keep() { run "$HOME" "$@"; }',
            'plain() { command cat "$@"; }; plain eleventh',
            'case "$B" in *third*) keep fourth a ;; fifth | sixth) echo "seventh" ;; esac',
            'if ! /usr/bin/eighth -q; then X=1 ninth && exec "$bin/tenth" "$@"; fi # eleventh',
            "cat > tool <<'END'",
            '#!/bin/sh',
            'exec twelfth',
            'END',
            "cat > data <<'END'",
            'thirteenth',
            'END',
            "sudo -n sh -c 'fourteenth'; ./fifteenth; tools/bin/sixteenth",
        ].join('\n');

        // When - it is read
        const found = [...programsOf(script)].filter((one) =>
            /th$|^(?:first|second|third)$/u.test(one),
        );

        // Then - each program is found, and no data, pattern or path
        expect(found.toSorted()).toStrictEqual([
            'eighth',
            'first',
            'fourteenth',
            'fourth',
            'ninth',
            'second',
            'tenth',
            'twelfth',
        ]);
    });

    // invariant: a program that another one starts is called too, whichever of the shell's ways hands it over.
    test.each([
        ['backquotes', 'x=`asked --x`; echo "a `asked` b"'],
        ['xargs', 'ls | xargs -0 -n 1 asked -q'],
        ['find -exec', String.raw`find . -name '*.zip' -exec asked -o {} \;`],
        ['nice', 'nice -n 5 asked x'],
        ['command', 'command asked x'],
        ['su -c', "su person -c 'asked x'"],
        ['a shell with options', "bash -e -c 'asked x'"],
        ['eval', 'eval "asked x"'],
        ['trap', "trap 'asked x' EXIT"],
        ['a file made of a command', 'diff <(asked x) file'],
        ['another in it', 'x=$(echo `asked x`)'],
        ['a text handed on input', 'cat <<END\na $(asked x)\nEND'],
    ])('a program started by %s is found', (_way, script) => {
        // Given - a script where only that way names the program
        const called = [...programsOf(script)];

        // Then - it is among those the script calls
        expect(called).toContain('asked');
    });

    test('a question about a program calls none', () => {
        // Given - where it is, and a search that starts nothing
        const called = [...programsOf('command -v asked; find . -name asked')];

        // Then - the search alone is called
        expect(called).toStrictEqual(['find']);

        // Then - a text whose ending word is quoted, which the shell hands over as it is
        expect([...programsOf("cat <<'END'\n$(asked x)\nEND")]).toStrictEqual(['cat']);
    });
});
