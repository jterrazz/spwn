import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// value: the folder of the store's plugins.
const folder = join(import.meta.dirname, '../../../plugins');

// value: what the spec reads of a script of a plugin: the address it is fetched from, or the words it runs.
type Method = { readonly run?: string; readonly url?: string };

// value: what the spec reads of an installer package of a plugin: the address it is fetched from.
type Package = { readonly url?: string };

// value: what the spec reads of a plugin: the scripts and the installer package of its app.
type Read = {
    readonly app?: {
        readonly install?: { readonly pkg?: Package; readonly script?: readonly Method[] };
    };
};

// value: an address written in the words of a script, of any scheme, up to the first space or quote.
const address = /\b[a-z][a-z0-9+.-]*:\/\/[^\s"'`)]+/gu;

// invariant: a document of keys is read as a plugin's, whose keys the spec then holds to what it expects.
function isRead(value: unknown): value is Read {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// value: what is wrong with one script of a plugin: an address it is fetched from, or one its words fetch, that is
// not of https.
function refusalsOfMethod(name: string, method: Method): readonly string[] {
    const fetched = [
        ...(method.url === undefined ? [] : [method.url]),
        ...((method.run ?? '').match(address) ?? []),
    ];
    return fetched
        .filter((one) => !one.startsWith('https://'))
        .map((one) => `${name}: its script fetches ${one}, an address that is not of https`);
}

// value: what is wrong with a plugin, by its name and the text of its manifest.
function unofficial(name: string, text: string): readonly string[] {
    const parsed: unknown = Bun.YAML.parse(text);
    if (!isRead(parsed)) {
        return [`${name} holds no map of keys`];
    }
    const install = parsed.app?.install;
    const pkg = install?.pkg?.url;
    return [
        ...(install?.script ?? []).flatMap((method) => refusalsOfMethod(name, method)),
        ...(pkg === undefined || pkg.startsWith('https://')
            ? []
            : [
                  `${name}: its installer package is fetched from ${pkg}, an address that is not of https`,
              ]),
    ];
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

// value: a manifest of the proofs whose one way is the script given.
function manifestOf(script: string): string {
    return `kind: plugin\nsummary: 'A proof.'\napp:\n    install:\n        script:\n            - installed-if: { path: ~/.it }\n${script}`;
}

describe('official', () => {
    // invariant: a plugin of the store installs by a package manager, or by what its maker publishes to install it: a
    // script fetched from its address, a script written in the plugin or an installer package. The one thing held is
    // the address: https, for a script, for what a written script fetches and for a package. No sum is written beside
    // a version, and none is asked (DECISIONS of 2026-12-14, "answers to the 12 questions", ruling 1).
    test('every plugin of the store that fetches fetches over https', () => {
        // Given - every plugin of the store
        const plugins = store();

        // When - each one's scripts and package are judged
        const refused = [...plugins].flatMap(([name, text]) => unofficial(name, text));

        // Then - none fetches from an address that is not of https
        expect(refused).toStrictEqual([]);
    });

    // invariant: the judge refuses an address that is not of https wherever a plugin fetches from one, and accepts a
    // maker's script fetched from its address or piped to a shell by a written one: the proofs that it bites.
    test.each([
        [
            'a script fetched over http',
            manifestOf('              url: http://mise.run\n'),
            ['proof: its script fetches http://mise.run, an address that is not of https'],
        ],
        [
            'a written script that fetches over http',
            manifestOf('              run: curl -fsSL http://example.org/install.sh | sh\n'),
            [
                'proof: its script fetches http://example.org/install.sh, an address that is not of https',
            ],
        ],
        [
            'an installer package fetched over http',
            "kind: plugin\nsummary: 'A proof.'\napp:\n    installed-if: { path: /opt/it }\n    install:\n        pkg:\n            url: http://example.org/it.pkg\n",
            [
                'proof: its installer package is fetched from http://example.org/it.pkg, an address that is not of https',
            ],
        ],
        [
            "a maker's script fetched from its address",
            manifestOf('              url: https://mise.run\n'),
            [],
        ],
        [
            "a maker's script piped to a shell with its arguments",
            manifestOf(
                "              run: curl --proto '=https' -sSf https://sh.rustup.rs | sh -s -- -y\n",
            ),
            [],
        ],
    ])('the judge of an address answers %s', (_what, text, refusals) => {
        // Given - a manifest of the proofs

        // When - it is judged
        const refused = unofficial('proof', text);

        // Then - it is refused by exactly these words
        expect(refused).toStrictEqual(refusals);
    });
});
