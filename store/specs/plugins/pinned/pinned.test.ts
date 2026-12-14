import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// value: the folder of the store's plugins.
const folder = join(import.meta.dirname, '../../../plugins');

// value: what the spec reads of a script of a plugin: its system, and its body, fetched from an address or written.
type Method = {
    readonly family?: string;
    readonly os?: string;
    readonly run?: string;
    readonly url?: string;
};

// value: what the spec reads of a plugin: the scripts of its app.
type Read = { readonly app?: { readonly install?: { readonly script?: readonly Method[] } } };

// value: an address a script fetches over https, up to the first space or quote.
const address = /https:\/\/[^\s"'`)]+/gu;

// value: a version in an address: three numbers, as every maker of the store tags a release.
const versioned = /\d+\.\d+\.\d+/u;

// value: a sum of sha256, written whole as the value of `want`, the one name every pinned body gives the sum it holds.
const sum = /\bwant=[0-9a-f]{64}\b/u;

// value: the test a body checks its archive by: what it hashed compared to `want`, the run stopped when they differ.
const check = /\s=\s*"\$want"\s*\]\s*\|\|/u;

// value: the first word of a line that writes outside the folder an archive is fetched into.
const write = /^\s*(?:install|tar|unzip|ln|mv|cp|mkdir)\s/mu;

// value: a fetched body handed straight to a shell, which no sum can check before it runs.
const piped = /\|\s*(?:\/bin\/)?(?:ba)?sh\b/u;

// value: the architectures a method must pin an archive for, each by the word its body tells it apart with and the
// name a refusal gives it: arm64 and x86-64 on Linux, by `uname -m`; arm64 on a Mac, by `uname -s` and `uname -m`
// joined, as a method for both systems tells them apart.
type Architecture = readonly [word: string, label: string];
const linuxArchitectures: readonly Architecture[] = [
    ['aarch64', 'Linux on arm64'],
    ['x86_64', 'Linux on x86-64'],
];
const macArchitectures: readonly Architecture[] = [['Darwin-arm64', 'macOS on arm64']];

// invariant: a document of keys is read as a plugin's, whose keys the spec then holds to what it expects.
function isRead(value: unknown): value is Read {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// value: the systems a method installs on, by its key: Linux, macOS or both.
function systemsOf(method: Method): readonly ('linux' | 'macos')[] {
    if (method.os === undefined && method.family === undefined) {
        return ['linux', 'macos'];
    }
    return method.os === 'macos' ? ['macos'] : ['linux'];
}

// value: what is wrong with how a body that fetches checks what it fetched: no sum written, none checked, or a write
// before the check; and a fetched body piped to a shell.
function refusalsOfCheck(name: string, body: string): readonly string[] {
    const checked = check.exec(body)?.index;
    const written = write.exec(body)?.index;
    const refusals: string[] = [];
    if (!sum.test(body) || checked === undefined) {
        refusals.push(`${name}: it fetches an archive and checks no sha256 of it`);
    } else if (written !== undefined && written < checked) {
        refusals.push(`${name}: it writes before it checks the sha256 of what it fetched`);
    }
    if (piped.test(body)) {
        refusals.push(`${name}: it pipes what it fetches to a shell`);
    }
    return refusals;
}

// value: what is wrong with one script of a plugin that fetches anything: an address served by its maker as it is
// today, never pinned; an address of no version; a sum missing or checked too late; a fetched body piped to a shell;
// an architecture the method installs on without an archive pinned for it.
function refusalsOfMethod(name: string, method: Method): readonly string[] {
    const script = method;
    if (script.url !== undefined) {
        return [
            `${name}: its script is fetched from ${script.url} as the install runs, a body no version and no sum of the plugin pin`,
        ];
    }
    const body = script.run ?? '';
    const fetched = body.match(address) ?? [];
    if (fetched.length === 0) {
        return [];
    }
    const architectures = systemsOf(method).flatMap((system) =>
        system === 'linux' ? linuxArchitectures : macArchitectures,
    );
    return [
        ...fetched
            .filter((one) => !versioned.test(one))
            .map((one) => `${name}: it fetches ${one}, an address that names no version`),
        ...refusalsOfCheck(name, body),
        ...architectures
            .filter(([word]) => !body.includes(word))
            .map(([, label]) => `${name}: it pins no archive for ${label}`),
    ];
}

// value: what is wrong with a plugin, by its name and the text of its manifest.
function unpinned(name: string, text: string): readonly string[] {
    const parsed: unknown = Bun.YAML.parse(text);
    if (!isRead(parsed)) {
        return [`${name} holds no map of keys`];
    }
    return (parsed.app?.install?.script ?? []).flatMap((method) => refusalsOfMethod(name, method));
}

// value: every plugin of the store, by its name, and the text of its manifest.
function store(): ReadonlyMap<string, string> {
    return new Map(
        readdirSync(folder)
            .filter((file) => file.endsWith('.yaml'))
            .toSorted()
            .map((file) => [
                file.slice(0, -'.yaml'.length),
                readFileSync(join(folder, file), 'utf8'),
            ]),
    );
}

// value: a manifest of the proofs whose one way is the script given, on the system given.
function manifestOf(system: string, script: string): string {
    return `kind: plugin\nsummary: 'A proof.'\napp:\n    install:\n        script:\n            - ${system}\n              installed-if: { path: ~/.it }\n${script}`;
}

// value: a body that pins the archive of each Linux architecture and checks its sum before it writes anything.
const pinnedBody = [
    '              run: |',
    '                  set -eu',
    '                  case "$(uname -m)" in',
    `                    aarch64) target=arm64; want=${'a'.repeat(64)} ;;`,
    `                    x86_64) target=x64; want=${'b'.repeat(64)} ;;`,
    '                  esac',
    '                  tmp=$(mktemp -d)',
    '                  curl -fsSL -o "$tmp/t.tar.gz" "https://example.org/releases/download/v1.2.3/t-$target.tar.gz"',
    '                  [ "$(sha256sum "$tmp/t.tar.gz" | cut -d\' \' -f1)" = "$want" ] || exit 1',
    '                  tar -xzf "$tmp/t.tar.gz" -C "$tmp" t',
    '                  install -m 0755 "$tmp/t" "$HOME/.local/bin/t"',
    '',
].join('\n');

describe('pinned', () => {
    // invariant: no plugin of the store installs from a moving installer: every script that fetches anything fetches an
    // address that names its release, holds the sha256 of each archive and checks it before it writes a byte, for each
    // architecture its method installs on; a script fetched from its address, whose body the maker may change any day,
    // is refused, so no install of the store is refused later as a source changed (plan amendment 205, PIN-INSTALLERS).
    test('every plugin of the store that fetches installs a release archive pinned by its version and its sha256', () => {
        // Given - every plugin of the store
        const plugins = store();

        // When - each one's scripts are judged
        const refused = [...plugins].flatMap(([name, text]) => unpinned(name, text));

        // Then - none fetches anything it does not pin
        expect(refused).toStrictEqual([]);
    });

    // invariant: the judge refuses each way a script can fetch what no plugin pins, and accepts the one way that pins
    // (plan amendment 205): the proofs that it bites.
    test.each([
        [
            'a script fetched from its address',
            manifestOf('family: linux', '              url: https://mise.run\n'),
            [
                'proof: its script is fetched from https://mise.run as the install runs, a body no version and no sum of the plugin pin',
            ],
        ],
        [
            'an archive of no version',
            manifestOf(
                'family: linux',
                pinnedBody.replace('download/v1.2.3/t-', 'latest/download/t-'),
            ),
            [
                'proof: it fetches https://example.org/releases/latest/download/t-$target.tar.gz, an address that names no version',
            ],
        ],
        [
            'an archive whose sum is never checked',
            manifestOf('family: linux', pinnedBody.replace(/^.*sha256sum.*\n/mu, '')),
            ['proof: it fetches an archive and checks no sha256 of it'],
        ],
        [
            'an archive hashed but never compared to its sum',
            manifestOf(
                'family: linux',
                pinnedBody.replace(
                    /^.*sha256sum.*$/mu,
                    '                  got=$(sha256sum "$tmp/t.tar.gz")',
                ),
            ),
            ['proof: it fetches an archive and checks no sha256 of it'],
        ],
        [
            'an archive written before its sum is checked',
            manifestOf(
                'family: linux',
                pinnedBody.replace(
                    '                  tmp=$(mktemp -d)\n',
                    '                  tmp=$(mktemp -d)\n                  mkdir -p "$HOME/.local/bin"\n',
                ),
            ),
            ['proof: it writes before it checks the sha256 of what it fetched'],
        ],
        [
            'a body piped to a shell',
            manifestOf(
                'family: linux',
                `${pinnedBody}                  curl -fsSL https://example.org/v1.2.3/setup.sh | sh\n`,
            ),
            ['proof: it pipes what it fetches to a shell'],
        ],
        [
            'an architecture left unpinned',
            manifestOf('sudo: false', pinnedBody),
            ['proof: it pins no archive for macOS on arm64'],
        ],
        [
            'the pinned archive of each Linux architecture',
            manifestOf('family: linux', pinnedBody),
            [],
        ],
    ])('the judge of a pin answers %s', (_what, text, refusals) => {
        // Given - a manifest of the proofs

        // When - it is judged
        const refused = unpinned('proof', text);

        // Then - it is refused by exactly these words
        expect(refused).toStrictEqual(refusals);
    });
});
