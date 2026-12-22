import {
    chmodSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { installer } from '../__setup__/installer.ts';

// value: the folder of the store's plugins.
const folder = join(import.meta.dirname, '../../../plugins');

// value: what the spec reads of a script of a plugin: the address it is fetched from, or the words it runs.
type Method = {
    readonly 'installed-if'?: { readonly script?: string };
    readonly from?: string;
    readonly run?: string;
    readonly url?: string;
};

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

// value: a line of a written script that hands what a command printed to a shell, which then runs it.
const piped = /\|\s*(?:sh|bash)\b/u;

// invariant: a shell answers a pipe by its last command alone, and a shell handed nothing ends well: a written script
// that pipes a download to a shell would end well on a failed fetch, and its install be recorded as done. So such a
// script stops at the first failure and answers a pipe by any command of it that failed, both said before the pipe.
function endsWellUnfetched(run: string): boolean {
    const lines = run.split('\n').map((line) => line.trim());
    const at = lines.findIndex((line) => piped.test(line));
    if (at === -1) {
        return false;
    }
    const before = lines.slice(0, at);
    return !(
        before.some((line) => /^set -[a-z]*e[a-z]*$/u.test(line)) &&
        before.includes('set -o pipefail')
    );
}

// invariant: a written script fetches over https alone, its redirects too, as the engine's own fetch of a script and of
// a package does: each `curl` of it is told `--proto '=https'` and `--proto-redir '=https'`, so an address of https
// that answers with a redirect elsewhere is refused by curl itself.
function leavesHttps(run: string): boolean {
    return run
        .split('\n')
        .filter((line) => /(?:^|\s)curl\s/u.test(line))
        .some(
            (line) =>
                !/\s--proto\s+'?=https'?(?:\s|$)/u.test(line) ||
                !/\s--proto-redir\s+'?=https'?(?:\s|$)/u.test(line),
        );
}

// value: the scripts of makers that edit the shell's startup files unless told not to, by the address they are served
// at, each with the switch that tells it not to: uv's, its maker's documented environment variable; rustup's, its
// argument; Bun's, which edits the file of the shell `SHELL` names and only prints the line for `sh` (each read
// 2026-12-14). Claude Code's, `https://claude.ai/install.sh`, is none of them: run once by a user whose shell is bash
// on Ubuntu 24.04, it left `~/.bashrc`, `~/.profile`, `~/.bash_profile`, `~/.zshrc`, `~/.zprofile` and `~/.zshenv`
// as they were and only printed the line to add (2026-12-15).
const startupEditors: ReadonlyMap<string, string> = new Map([
    ['https://astral.sh/uv/install.sh', 'UV_NO_MODIFY_PATH=1'],
    ['https://bun.sh/install', 'SHELL=/bin/sh'],
    ['https://sh.rustup.rs', '--no-modify-path'],
]);

// invariant: Spwn removes only what it installed, and writes a startup file of the shell only inside its own managed
// block (DECISIONS of 2026-12-13): a maker's script that edits those files outside any block leaves edits no removal
// takes back, so a script of such a maker is written to run it with its switch that leaves them alone.
function editsStartupFiles(
    name: string,
    method: Method,
    fetched: readonly string[],
): readonly string[] {
    return fetched.flatMap((one) => {
        const switched = startupEditors.get(one);
        return switched === undefined || (method.run ?? '').includes(switched)
            ? []
            : [
                  `${name}: its script runs ${one}, which edits the shell's startup files, without ${switched}`,
              ];
    });
}

// value: what is wrong with one script of a plugin: an address it is fetched from, or one its words fetch, that is
// not of https, a download its words pipe to a shell with nothing that fails the script when the fetch fails, a curl
// of its words a redirect may take off https, and a maker's script run without its switch that leaves the shell's
// startup files alone.
function refusalsOfMethod(name: string, method: Method): readonly string[] {
    const fetched = [
        ...(method.url === undefined ? [] : [method.url]),
        ...((method.run ?? '').match(address) ?? []),
    ];
    return [
        ...fetched
            .filter((one) => !one.startsWith('https://'))
            .map((one) => `${name}: its script fetches ${one}, an address that is not of https`),
        ...(endsWellUnfetched(method.run ?? '')
            ? [
                  `${name}: its script pipes a download to a shell and ends well when the fetch fails: no \`set -e\` and \`set -o pipefail\` before the pipe`,
              ]
            : []),
        ...(leavesHttps(method.run ?? '')
            ? [
                  `${name}: its script fetches by curl without \`--proto '=https'\` and \`--proto-redir '=https'\`, so a redirect may leave https`,
              ]
            : []),
        ...editsStartupFiles(name, method, fetched),
    ];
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
        ...(install?.script ?? []).flatMap((method) =>
            refusalsOfMethod(name, { ...method, run: installer(name, method) }),
        ),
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
    test('the store keeps installers in files and only short probes inline', () => {
        // Given - all shipped manifests
        const inline: string[] = [];
        for (const [name, text] of store()) {
            const parsed: unknown = Bun.YAML.parse(text);
            if (isRead(parsed)) {
                for (const method of parsed.app?.install?.script ?? []) {
                    const probe = method['installed-if']?.script ?? '';
                    if (method.run !== undefined || probe.length > 128 || /[\r\n]/u.test(probe)) {
                        inline.push(name);
                    }
                }
            }
        }

        // Then - no installer or long probe lives in YAML
        expect(inline).toStrictEqual([]);
    });

    // invariant: a plugin of the store installs by a package manager, or by what its maker publishes to install it: a
    // script fetched from its address, a script written in the plugin or an installer package. The one thing held is
    // the address: https, for a script, for what a written script fetches and for a package. No sum is written beside
    // a version, and none is asked (DECISIONS of 2026-12-14, "answers to the 12 questions", ruling 1). A written script
    // that pipes a download to a shell fails when its fetch fails, so a machine the script never reached is not
    // recorded as holding what it installs.
    test('every plugin of the store that fetches fetches over https, and fails when its fetch fails', () => {
        // Given - every plugin of the store
        const plugins = store();

        // When - each one's scripts and package are judged
        const refused = [...plugins].flatMap(([name, text]) => unofficial(name, text));

        // Then - none fetches from an address that is not of https
        expect(refused).toStrictEqual([]);
    });

    // invariant: the judge refuses an address that is not of https wherever a plugin fetches from one and a download
    // piped to a shell that a failed fetch leaves ending well, and accepts a maker's script fetched from its address
    // or piped to a shell by a written script that stops on a failed fetch: the proofs that it bites.
    test.each([
        [
            'a script fetched over http',
            manifestOf('              url: http://mise.run\n'),
            ['proof: its script fetches http://mise.run, an address that is not of https'],
        ],
        [
            'a written script that fetches over http',
            manifestOf(
                "              run: |\n                  set -eu\n                  set -o pipefail\n                  curl --proto '=https' --proto-redir '=https' -fsSL http://example.org/install.sh | sh\n",
            ),
            [
                'proof: its script fetches http://example.org/install.sh, an address that is not of https',
            ],
        ],
        [
            'a download piped to a shell on one line, which ends well when the fetch fails',
            manifestOf(
                "              run: curl --proto '=https' --proto-redir '=https' -sSf https://sh.rustup.rs | sh -s -- -y --no-modify-path\n",
            ),
            [
                'proof: its script pipes a download to a shell and ends well when the fetch fails: no `set -e` and `set -o pipefail` before the pipe',
            ],
        ],
        [
            'a download piped to a shell that stops at a failure but answers the pipe by its shell alone',
            manifestOf(
                "              run: |\n                  set -eu\n                  curl --proto '=https' --proto-redir '=https' -fsSL https://example.org/install.sh | bash\n",
            ),
            [
                'proof: its script pipes a download to a shell and ends well when the fetch fails: no `set -e` and `set -o pipefail` before the pipe',
            ],
        ],
        [
            'a download piped to a shell with the pipe answered by any failure only after it',
            manifestOf(
                "              run: |\n                  set -eu\n                  curl --proto '=https' --proto-redir '=https' -fsSL https://example.org/install.sh | sh\n                  set -o pipefail\n",
            ),
            [
                'proof: its script pipes a download to a shell and ends well when the fetch fails: no `set -e` and `set -o pipefail` before the pipe',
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
            "uv's script fetched from its address, which cannot carry its switch",
            manifestOf('              url: https://astral.sh/uv/install.sh\n'),
            [
                "proof: its script runs https://astral.sh/uv/install.sh, which edits the shell's startup files, without UV_NO_MODIFY_PATH=1",
            ],
        ],
        [
            "rustup's script run without its switch",
            manifestOf(
                "              run: |\n                  set -eu\n                  set -o pipefail\n                  curl --proto '=https' --proto-redir '=https' -sSf https://sh.rustup.rs | sh -s -- -y\n",
            ),
            [
                "proof: its script runs https://sh.rustup.rs, which edits the shell's startup files, without --no-modify-path",
            ],
        ],
        [
            "Bun's script fetched and run by bash with the owner's shell",
            manifestOf(
                '              run: |\n                  set -eu\n                  curl --proto \'=https\' --proto-redir \'=https\' -fsSL https://bun.sh/install -o "$d/install"\n                  bash "$d/install"\n',
            ),
            [
                "proof: its script runs https://bun.sh/install, which edits the shell's startup files, without SHELL=/bin/sh",
            ],
        ],
        [
            "uv's script fetched to a file and run with its switch",
            manifestOf(
                '              run: |\n                  set -eu\n                  curl --proto \'=https\' --proto-redir \'=https\' -LsSf https://astral.sh/uv/install.sh -o "$d/install.sh"\n                  UV_NO_MODIFY_PATH=1 sh "$d/install.sh"\n',
            ),
            [],
        ],
        [
            "a maker's script fetched from its address",
            manifestOf('              url: https://mise.run\n'),
            [],
        ],
        [
            "a maker's script piped to a shell with its arguments, by a script that stops on a failed fetch",
            manifestOf(
                "              run: |\n                  set -eu\n                  set -o pipefail\n                  curl --proto '=https' --proto-redir '=https' -sSf https://sh.rustup.rs | sh -s -- -y --no-modify-path\n                  \"$HOME/.cargo/bin/rustup\" --version\n",
            ),
            [],
        ],
        [
            'a written script whose curl follows a redirect wherever it leads',
            manifestOf(
                '              run: |\n                  set -eu\n                  curl --proto \'=https\' -fsSL https://example.org/install -o "$d/install"\n                  sh "$d/install"\n',
            ),
            [
                "proof: its script fetches by curl without `--proto '=https'` and `--proto-redir '=https'`, so a redirect may leave https",
            ],
        ],
        [
            'a written script whose curl takes any protocol',
            manifestOf(
                '              run: |\n                  set -eu\n                  curl --proto-redir \'=https\' -fsSL https://example.org/install -o "$d/install"\n                  sh "$d/install"\n',
            ),
            [
                "proof: its script fetches by curl without `--proto '=https'` and `--proto-redir '=https'`, so a redirect may leave https",
            ],
        ],
    ])('the judge of a script answers %s', (_what, text, refusals) => {
        // Given - a manifest of the proofs

        // When - it is judged
        const refused = unofficial('proof', text);

        // Then - it is refused by exactly these words
        expect(refused).toStrictEqual(refusals);
    });

    // invariant: rustup's written script on macOS ends in failure when its download fails, so the engine, which settles
    // a script that ran to its end, never records rustup installed on a Mac the installer never reached. It runs in
    // bash, the shell macOS's /bin/sh is, with a `curl` that fails first on its PATH and a home of its own.
    test("rustup's script on macOS fails when its download fails", () => {
        // Given - the script, a curl that fails as a refused fetch does, and a home no file of the owner's is in
        const parsed: unknown = Bun.YAML.parse(store().get('rustup') ?? '');
        const run = installer(
            'rustup',
            isRead(parsed) ? parsed.app?.install?.script?.[0] : undefined,
        );
        const home = mkdtempSync(join(tmpdir(), 'spwn-rustup-'));
        const bin = join(home, 'bin');
        mkdirSync(bin);
        writeFileSync(join(bin, 'curl'), '#!/bin/sh\nexit 22\n');
        chmodSync(join(bin, 'curl'), 0o755);

        // When - the script runs
        const ran = Bun.spawnSync(['bash', '-c', run], {
            env: { HOME: home, PATH: `${bin}:/usr/bin:/bin` },
            stderr: 'pipe',
            stdout: 'pipe',
        });
        rmSync(home, { force: true, recursive: true });

        // Then - it is the script that fetches rustup's installer, and it ends in failure
        expect([run.includes('https://sh.rustup.rs'), ran.exitCode === 0]).toStrictEqual([
            true,
            false,
        ]);
    });

    // invariant: uv's and Bun's written scripts, which fetch their makers' to a file and run it, end in failure when
    // their download fails, so the engine never records either installed on a machine the installer never reached. They
    // run in `sh`, the shell a written script runs by, with a `curl` that fails first on its PATH and a home of its own.
    test.each(['uv', 'bun'])("%s's script fails when its download fails", (name) => {
        // Given - the script, a curl that fails as a refused fetch does, and a home no file of the owner's is in
        const parsed: unknown = Bun.YAML.parse(store().get(name) ?? '');
        const run = installer(name, isRead(parsed) ? parsed.app?.install?.script?.[0] : undefined);
        const home = mkdtempSync(join(tmpdir(), `spwn-${name}-`));
        const bin = join(home, 'bin');
        mkdirSync(bin);
        writeFileSync(join(bin, 'curl'), '#!/bin/sh\nexit 22\n');
        chmodSync(join(bin, 'curl'), 0o755);

        // When - the script runs
        const ran = Bun.spawnSync(['sh', '-c', run], {
            env: { HOME: home, PATH: `${bin}:/usr/bin:/bin` },
            stderr: 'pipe',
            stdout: 'pipe',
        });
        rmSync(home, { force: true, recursive: true });

        // Then - it is a written script that fetches its maker's, and it ends in failure
        expect([run.includes(' https://'), ran.exitCode === 0]).toStrictEqual([true, false]);
    });
});
