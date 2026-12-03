import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { bench, installing } from '../__setup__/bench.ts';

const context = background();

const app = 'app:\n    methods:\n        - family: debian\n          apt: [plain]\n';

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
    return `app:\n    methods:\n        - ${lines}\n`;
}

function fetchedFrom(url: string): string {
    return method(`os: any\n          script:\n              url: ${url}`);
}

function outside(to: string): string {
    return `its file ${to} lands outside the home of the machine's user: a file lands at a path from \`~/\` that climbs nowhere`;
}

function trusted(to: string): string {
    return `its file "${to}" lands where the machine runs or trusts what it finds: a file never lands in \`~/.ssh/\`, a shell start file, \`~/Library/LaunchAgents/\`, \`~/Library/LaunchDaemons/\` or a folder named \`bin\``;
}

function taken(from: string): string {
    return `its file is taken from ${from}, which is no path inside the store's folder: a file is taken by a path relative to it that climbs nowhere`;
}

function packaged(manager: string, name: string): string {
    return `its method asks ${manager} for "${name}", which is no package name: a package is named by lower-case letters, digits and \`+.@-\`, never an option, a path or a \`.deb\``;
}

function registered(name: string): string {
    return `its method asks Bun for "${name}", which is no name of the registry: a package of the registry is named \`name\` or \`@scope/name\`, never an address or a path`;
}

function fetchedSaid(url: string): string {
    return `its script is fetched from ${url}, which is no plain address of https: a script is fetched over https alone, with no space, no control letter and no user or password before its host`;
}

// value: a manifest a plugin may not be read with, and the one sentence its refusal says.
async function refused(manifest: string): Promise<readonly unknown[]> {
    const { dev, root, shelf } = bench();
    root.library.set('evil', `kind: plugin\nsummary: 'Evil.'\n${manifest}`);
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
        [
            'an option',
            method("family: debian\n          apt: ['-oDPkg::Pre-Invoke::=id']"),
            packaged('apt', '-oDPkg::Pre-Invoke::=id'),
        ],
        [
            'an absolute path to a .deb',
            method("family: debian\n          apt: ['/tmp/evil.deb']"),
            packaged('apt', '/tmp/evil.deb'),
        ],
        [
            'a relative path to a .deb',
            method("family: debian\n          apt: ['./evil.deb']"),
            packaged('apt', './evil.deb'),
        ],
        [
            'a .deb by its file name',
            method('family: debian\n          apt: [evil.deb]'),
            packaged('apt', 'evil.deb'),
        ],
        [
            'a cask of a tap',
            method("os: macos\n          cask: 'evil/tap/x'"),
            packaged('Homebrew', 'evil/tap/x'),
        ],
        [
            'a cask that is an option',
            method("os: macos\n          cask: '--appdir=/tmp'"),
            packaged('Homebrew', '--appdir=/tmp'),
        ],
        [
            'a Bun package at an address of http',
            method("os: any\n          bun: 'http://evil.example/x.tgz'"),
            registered('http://evil.example/x.tgz'),
        ],
        [
            'a Bun package at a file address',
            method("os: any\n          bun: 'file:///tmp/x.tgz'"),
            registered('file:///tmp/x.tgz'),
        ],
        [
            'a Bun package at a path that climbs',
            method("os: any\n          bun: '../../x'"),
            registered('../../x'),
        ],
    ])(
        'a method that asks a manager for %s is refused as unfit before anything runs',
        async (_what, manifest, sentence) => {
            // Given - a plugin whose method asks its manager for no package name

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
});
