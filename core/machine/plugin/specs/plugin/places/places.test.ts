import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { bench, installing } from '../__setup__/bench.ts';

const context = background();

const app = 'app:\n    from:\n        apt: [plain]\n';

function settingTo(to: string): string {
    return `settings:\n    - name: keys\n      summary: 'Keys.'\n      files:\n          - from: keys\n            to: ${to}\n${app}`;
}

function settingFrom(from: string): string {
    return `settings:\n    - name: keys\n      summary: 'Keys.'\n      files:\n          - from: ${from}\n            to: ~/.config/tool/keys\n${app}`;
}

// value: the escape of a letter by its code, as YAML reads it in double quotes and a sentence quotes it.
function escaped(code: string): string {
    return `\\u${code}`;
}

function method(lines: string): string {
    return `app:\n    from:\n        ${lines}\n`;
}

function fetchedFrom(url: string): string {
    return method(`script:\n            - url: ${url}\n              creates: ~/.it`);
}

function outside(to: string): string {
    return `its file ${to} lands outside the home of the machine's user: a file lands at a path from \`~/\` that climbs nowhere`;
}

function trusted(to: string): string {
    return `its file "${to}" lands where the machine runs or trusts what it finds: a file never lands in \`~/.ssh/\`, a file a shell reads at its start, its login or its logout, \`~/.inputrc\`, \`~/Library/LaunchAgents/\`, \`~/Library/LaunchDaemons/\` or a folder named \`bin\``;
}

function taken(from: string): string {
    return `its file is taken from ${from}, which is no path inside the store's folder: a file is taken by a path relative to it that climbs nowhere`;
}

function packaged(name: string): string {
    return `its app asks apt for "${name}", which is no name of one package: a package is named by lower-case letters, digits and \`+.-\`, from a letter or a digit to a letter, a digit or \`+\`, never an option, a path, a \`.deb\`, a version, a release, an architecture, a removal or a pattern`;
}

function casked(name: string): string {
    return `its app asks Homebrew for "${name}", which is no token of one cask: a cask is named by lower-case letters and digits joined by single dashes, with at most one \`@version\` after them, never an option, a tap, a path, an address or a pattern`;
}

function formulated(name: string): string {
    return `its app asks Homebrew for "${name}", which is no name of one formula: a formula is named by lower-case letters, digits, \`-\` and \`+\`, from a letter or a digit to a letter, a digit or \`+\`, with at most one \`@version\` after them, never an option, a tap, a path, an address or a pattern`;
}

function registered(name: string): string {
    return `its app asks Bun for "${name}", which is no name of one package of the registry: a package is named \`name\` or \`@scope/name\`, in lower-case letters, digits and \`._-\`, from and to a letter or a digit, never a version, a tag, a repository, an address, a path or an archive`;
}

function fetchedSaid(url: string): string {
    return `its script is fetched from ${url}, which is no plain address of https: a script is fetched over https alone, with no space, no control letter and no user or password before its host`;
}

// value: a manifest a plugin may not be read with, and the one sentence its refusal says.
async function refused(manifest: string): Promise<readonly unknown[]> {
    const { dev, root, shelf } = bench();
    root.library.set('evil', `kind: plugin\nsummary: 'Evil.'\n${manifest}`);
    root.files.set('evil/keys', 'keys');
    const told = await dev.command(...installing('evil'));
    const rows = await shelf.rows(context);
    return [
        told,
        [...rows.keys()],
        root.asked,
        dev.ran.filter((line) => line !== 'uname -s' && !line.startsWith('dpkg-query ')),
    ];
}

function unfit(sentence: string): readonly unknown[] {
    return [[2, '', `plugins.unfit: evil: ${sentence}`], [], [], []];
}

describe('places', () => {
    afterEach(settled);

    test.each([
        ['an option', 'apt', '-oDPkg::Pre-Invoke::=id'],
        ['an absolute path to a .deb', 'apt', '/tmp/evil.deb'],
        ['a relative path to a .deb', 'apt', './evil.deb'],
        ['a .deb by its file name', 'apt', 'evil.deb'],
        ['a name with the mark that removes it', 'apt', 'sudo-'],
        ['a pattern that ends in a dot', 'apt', 'a.'],
        ['a pattern anchored', 'apt', '^gitk$'],
        ['a pattern of the shell', 'apt', 'git*'],
        ['a pattern of apt, written short', 'apt', '~ngitk'],
        ['a pattern of apt, written long', 'apt', '?name(gitk)'],
        ['a task', 'apt', 'gnome-desktop^'],
        ['a name at a version', 'apt', 'git=1:2.43.0-1ubuntu7'],
        ['a name of a release', 'apt', 'git/noble'],
        ['a name of an architecture', 'apt', 'git:arm64'],
        ['a name in upper case', 'apt', 'Git'],
        ['a cask of a tap', 'cask', 'evil/tap/x'],
        ['a cask that is an option', 'cask', '--appdir=/tmp'],
        ['a cask that ends in a dash', 'cask', 'zed-'],
        ['a cask that ends in a plus', 'cask', 'zed+'],
        ['a cask that is a pattern', 'cask', 'ze*'],
        ['a cask that is a file', 'cask', 'zed.rb'],
        ['a cask in upper case', 'cask', 'ZED'],
        ['a cask at two versions', 'cask', 'zed@1@2'],
        ['a formula of a tap', 'brew', 'someone/tap/jq'],
        ['a formula of the core tap, written whole', 'brew', 'homebrew/core/jq'],
        ['a formula that is an option', 'brew', '--HEAD'],
        ['a formula that is a short option', 'brew', '-s'],
        ['a formula at an absolute path', 'brew', '/tmp/jq.rb'],
        ['a formula at a relative path', 'brew', './jq.rb'],
        ['a formula that is a file', 'brew', 'jq.rb'],
        ['a formula at an address', 'brew', 'https://evil.example/jq.rb'],
        ['a formula that is a pattern', 'brew', 'j*'],
        ['a formula in upper case', 'brew', 'JQ'],
        ['a formula that ends in a dash', 'brew', 'jq-'],
        ['a formula at two versions', 'brew', 'python@3@12'],
        ['a formula at an empty version', 'brew', 'python@'],
        ['a Bun package at an address of http', 'bun', 'http://evil.example/x.tgz'],
        ['a Bun package at a file address', 'bun', 'file:///tmp/x.tgz'],
        ['a Bun package at a path that climbs', 'bun', '../../x'],
        ['a Bun package at a version', 'bun', 'is-number@7.0.0'],
        ['a Bun package at a tag', 'bun', 'is-number@latest'],
        ['a Bun package of a repository', 'bun', 'someone/is-number'],
        ['a Bun package of a host of repositories', 'bun', 'github:someone/is-number'],
        ['a Bun package under another name', 'bun', 'npm:is-number'],
        ['a Bun package that is an archive', 'bun', 'evil.tgz'],
        ['a Bun package that is a packed archive', 'bun', 'evil.tar.gz'],
        ['a Bun package that ends in a dot', 'bun', 'is-number.'],
    ] as const)(
        'an app that asks a manager for %s is refused as unfit before anything runs',
        async (_what, way, name) => {
            // Given - a plugin whose method asks its manager for no name of one package
            const manifest = method(
                {
                    apt: `apt: ['${name}']`,
                    bun: `bun: '${name}'`,
                    cask: `cask: '${name}'`,
                    brew: `brew: '${name}'`,
                }[way],
            );
            const sentence = { apt: packaged, brew: formulated, bun: registered, cask: casked }[
                way
            ](name);

            // When - it is installed on the owner's word
            const got = await refused(manifest);

            // Then - refused in its sentence; nothing was recorded or run
            expect(got).toStrictEqual(unfit(sentence));
        },
    );

    test.each([
        ['the root', '/etc/passwd', '"/etc/passwd"'],
        ['a home', '~/.ssh/id_ed25519', '"~/.ssh/id_ed25519"'],
        ['a path that climbs', '../../secret', '"../../secret"'],
        ['a path that climbs from inside', 'keys/../../secret', '"keys/../../secret"'],
        ['NUL', String.raw`"a\0b"`, String.raw`"a\u0000b"`],
    ])(
        "a file taken from %s, outside the store's folder, is refused as unfit before anything runs",
        async (_what, from, said) => {
            // Given - a setting whose file is taken from outside the store's folder

            // When - its plugin is installed on the owner's word
            const got = await refused(settingFrom(from));

            // Then - refused in its sentence; nothing was recorded or run
            expect(got).toStrictEqual(unfit(taken(said)));
        },
    );

    test.each([
        ['`..` right after `~/`', '~/../outside', '"~/../outside"'],
        ['`..` deeper in the home', '~/.config/../../x', '"~/.config/../../x"'],
        ['a C1 control letter', String.raw`"~/a\x85b"`, String.raw`"~/a\u0085b"`],
        ['a line separator', `"~/a${escaped('2028')}b"`, `"~/a${escaped('2028')}b"`],
        ['a paragraph separator', `"~/a${escaped('2029')}b"`, `"~/a${escaped('2029')}b"`],
    ])(
        'a file that lands at a path with %s is refused as unfit before anything runs',
        async (_what, to, said) => {
            // Given - a setting whose file lands at no path from `~/` that climbs nowhere

            // When - its plugin is installed on the owner's word
            const got = await refused(settingTo(to));

            // Then - refused in its sentence; nothing was recorded or run
            expect(got).toStrictEqual(unfit(outside(said)));
        },
    );

    test.each([
        ['~/.ssh/authorized_keys'],
        ['~/.SSH/config'],
        ['~/.zshrc'],
        ['~/.zprofile'],
        ['~/.bashrc'],
        ['~/.bash_profile'],
        ['~/.profile'],
        ['~/.zshenv'],
        ['~/.zlogin'],
        ['~/.bash_login'],
        ['~/.zlogout'],
        ['~/.bash_logout'],
        ['~/.inputrc'],
        ['~/Library/LaunchAgents/evil.plist'],
        ['~/Library/LaunchDaemons/evil.plist'],
        ['~/.local/bin/evil'],
        ['~/tools/bin/evil'],
    ])(
        'a file that lands at %s, where the machine runs or trusts what it finds, is refused as unfit before anything runs',
        async (to) => {
            // Given - a setting whose file lands where the machine runs or trusts what it finds

            // When - its plugin is installed on the owner's word
            const got = await refused(settingTo(to));

            // Then - refused in its sentence; nothing was recorded or run
            expect(got).toStrictEqual(unfit(trusted(to)));
        },
    );

    test.each([
        ['a space', String.raw`"https://get.example/a b"`, String.raw`"https://get.example/a b"`],
        ['a tab', String.raw`"https://get.example/a\tb"`, String.raw`"https://get.example/a\tb"`],
        ['DEL', String.raw`"https://get.example/\x7f"`, String.raw`"https://get.example/\u007f"`],
        [
            'a user and a password',
            'https://user:pw@get.example/i.sh',
            '"https://withheld@get.example/i.sh"',
        ],
        [
            'a user that looks like the host',
            'https://get.example@evil.example/i.sh',
            '"https://get.example@evil.example/i.sh"',
        ],
    ])(
        'a script fetched from an address with %s is refused as unfit before anything is fetched',
        async (_what, url, said) => {
            // Given - a script fetched from an address that is no plain address of https

            // When - its plugin is installed on the owner's word
            const got = await refused(fetchedFrom(url));

            // Then - refused in its sentence; nothing was fetched, recorded or run
            expect(got).toStrictEqual(unfit(fetchedSaid(said)));
        },
    );

    // invariant: one manager, two scripts: each script names its own system, and two that both could run on one
    // system are refused, whichever the order; a script that names none is for every system and stands alone.
    test.each([
        [
            'two for macOS',
            '{os: macos, run: a, creates: ~/.a}',
            '{os: macos, run: b, creates: ~/.b}',
        ],
        [
            'one for Debian and one for every Linux',
            '{family: debian, run: a, creates: ~/.a}',
            '{family: linux, run: b, creates: ~/.b}',
        ],
        [
            'one for every system beside one for macOS',
            '{run: a, creates: ~/.a}',
            '{os: macos, run: b, creates: ~/.b}',
        ],
    ])(
        'two scripts that meet on one system, %s, are refused as unfit before anything runs',
        async (_what, one, other) => {
            // Given - a plugin whose two scripts could both run on one system
            const manifest = method(`script:\n            - ${one}\n            - ${other}`);

            // When - it is installed on the owner's word
            const got = await refused(manifest);

            // Then - refused in its sentence; nothing was recorded or run
            expect(got).toStrictEqual(
                unfit(
                    'two of its scripts are for one system: each script names its own, by `os` or by `family`, and one that names none is the only one',
                ),
            );
        },
    );

    test('a script for macOS and one for Debian install on Ubuntu by the one for Debian', async () => {
        // Given - a plugin with one script per system
        const { dev, root } = bench();
        root.library.set(
            'two',
            "kind: plugin\nsummary: 'Two.'\napp:\n    from:\n        script:\n            - {os: macos, run: install-mac, creates: ~/.it}\n            - {family: debian, run: install-deb, creates: ~/.it}\n",
        );
        dev.answer('', 0, '/bin/sh', '-c', 'install-deb');

        // When - it is installed on the owner's word
        const [exit] = await dev.command(...installing('two'));

        // Then - the script for Debian ran, never the one for macOS
        expect([
            exit,
            dev.ran.includes('/bin/sh -c install-deb'),
            dev.ran.includes('/bin/sh -c install-mac'),
        ]).toStrictEqual([0, true, false]);
    });
});
