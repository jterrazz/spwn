import type { Ran } from '../../../../../extension/machine.ts';

// value: the apps the App Store of the world sells, by id: their name and the version it holds each at, unless the
// state says another as `mas-store:<id>@<version>`.
const sold = new Map([
    ['424389933', ['Final Cut Pro', '11.1']],
    ['634148309', ['Logic Pro', '11.2']],
]);

// value: the version the App Store holds an app at now.
function newest(held: ReadonlySet<string>, id: string): string {
    const said = [...held].find((one) => one.startsWith(`mas-store:${id}@`));
    return said?.slice(`mas-store:${id}@`.length) ?? sold.get(id)?.[1] ?? '';
}

// value: the apps the machine holds from the App Store, as `mas-app:<id>@<version>`, by id.
function apps(held: ReadonlySet<string>): ReadonlyMap<string, string> {
    return new Map(
        [...held].flatMap((one) => {
            const read = /^mas-app:(?<id>\d+)@(?<version>.+)$/u.exec(one)?.groups;
            return read?.id === undefined ? [] : [[read.id, read.version ?? ''] as const];
        }),
    );
}

// value: what `mas info` prints of an app, as mas documents it: its name, version and price, then where it is sold.
function info(held: ReadonlySet<string>, id: string): Ran {
    const app = sold.get(id);
    return app === undefined
        ? { exit: 1, output: 'Error: No apps found\n' }
        : {
              exit: 0,
              output: `${app[0]} ${newest(held, id)} [299.99 USD]\nBy: Apple\nFrom: https://apps.apple.com/app/id${id}?mt=12\n`,
          };
}

// value: what `mas account` prints from macOS 12 on, signed in or not (mas 2.2.2, MASError.notSupported, on its
// errors, exit 1); on an older macOS (`mas-macos-11`) it says who is signed in, or `Not signed in`.
const unsupported =
    'Error: This command is not supported on this macOS version due to changes in macOS.\nSee: https://github.com/mas-cli/mas#known-issues\n';

// value: what an install prints on a Mac signed out: mas 2.x wraps the App Store's refusal as
// `Download request failed: <its words>` (MASError.purchaseFailed); the App Store's own words here are unmeasured,
// owed to a throwaway macOS guest.
const refusedSignedOut =
    'Error: Download request failed: Sign in to the App Store to download this app.\n';

// value: an install, which puts the app at the version the App Store holds now, or fails signed out
// (no `mas-account`) or over the network (`mas-offline`).
function installed(held: Set<string>, id: string): Ran {
    if (!held.has('mas-account')) {
        return { exit: 1, output: refusedSignedOut };
    }
    if (held.has('mas-offline')) {
        return {
            exit: 1,
            output: 'Error: Download request failed: The network connection was lost.\n',
        };
    }
    for (const one of held) {
        if (one.startsWith(`mas-app:${id}@`)) {
            held.delete(one);
        }
    }
    held.add(`mas-app:${id}@${newest(held, id)}`);
    return { exit: 0, output: '' };
}

// value: what mas 7 prints when it is asked to install as the user, with no terminal: it starts
// `/usr/bin/sudo mas <verb> --force <ids>` itself (`AppStoreAction.apps`), and sudo asks a password nobody types.
const raisedItsOwnSudo =
    'sudo: a terminal is required to read the password; either use the -S option to read from standard input or configure an askpass helper\nsudo: a password is required\n';

// value: the shell mas is told through as root, mas found in Homebrew's folders.
const asRoot =
    'PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin; export PATH; exec mas "$@" 2>&1';

// value: where mas is on the machine, as root finds it in Homebrew's folders: on Apple silicon, or on Intel
// (`mas-intel`).
const masAt = '/opt/homebrew/bin/mas';
const masOnIntel = '/usr/local/bin/mas';

// value: the shell mas is told through as root once a plan named it by its absolute path, handed as its own name.
const asRootAt = 'exec "$0" "$@" 2>&1';

// value: the words mas is told, bare or through the shell that hands its errors to its output, and whether as root.
function told(
    argv: readonly string[],
): undefined | { readonly words: readonly string[]; readonly root: boolean } {
    if (argv[0] === 'mas') {
        return { root: false, words: argv.slice(1) };
    }
    if (argv[0] !== '/bin/sh' || argv[1] !== '-c') {
        return undefined;
    }
    if (argv[2] === 'mas list 2>/dev/null || :') {
        return { root: false, words: ['list'] };
    }
    if (argv[2] === 'exec mas "$@" 2>&1' || argv[2] === asRoot) {
        return { root: argv[2] === asRoot, words: argv.slice(4) };
    }
    if (argv[2] === asRootAt && (argv[3] === masAt || argv[3] === masOnIntel)) {
        return { root: true, words: argv.slice(4) };
    }
    return undefined;
}

// value: whether mas is on the machine, put there as a program or as Homebrew's formula.
function there(held: Set<string>): boolean {
    return held.has('mas') || held.has('formula:mas');
}

// value: whether the words ask where root finds mas.
function asksWhere(argv: readonly string[]): boolean {
    return (
        argv[0] === '/bin/sh' && argv[1] === '-c' && argv[2]?.endsWith('; command -v mas') === true
    );
}

// value: where root finds mas: none without it, a word that is no path (`mas-unplaced`), or its path.
function found(held: Set<string>): Ran {
    if (held.has('mas-unplaced')) {
        return { exit: 0, output: 'mas\n' };
    }
    if (!there(held)) {
        return { exit: 1, output: '' };
    }
    return { exit: 0, output: `${held.has('mas-intel') ? masOnIntel : masAt}\n` };
}

// value: what mas answers once on the machine, put there as a program or as Homebrew's formula: where root finds it,
// or a word that is no path (`mas-unplaced`), its version, whether
// an account is signed in (`mas-account`), an app's info, what it holds, and an install, which puts the
// app at the version the App Store holds now, or fails signed out, and, asked as the user, raises its own sudo, which
// asks a password nobody types; with no mas, the shell finds no program.
export function masAnswers(held: Set<string>, argv: readonly string[]): Ran | undefined {
    if (asksWhere(argv)) {
        return found(held);
    }
    const asked = told(argv);
    if (asked === undefined) {
        return undefined;
    }
    const [verb = '', id = ''] = asked.words;
    if (!there(held)) {
        return argv[2]?.endsWith('|| :') === true
            ? { exit: 0, output: '' }
            : { exit: 127, output: 'mas: command not found\n' };
    }
    const holding = apps(held);
    switch (verb) {
        case 'version': {
            return { exit: 0, output: '2.2.0\n' };
        }
        case 'account': {
            if (!held.has('mas-macos-11')) {
                return { exit: 1, output: unsupported };
            }
            return held.has('mas-account')
                ? { exit: 0, output: 'owner@example.com\n' }
                : { exit: 1, output: 'Error: Not signed in\n' };
        }
        case 'info': {
            return info(held, id);
        }
        case 'list': {
            const lines = [...holding].map(
                ([one, version]) => `${one}  ${sold.get(one)?.[0] ?? one}  (${version})`,
            );
            return { exit: 0, output: lines.join('\n') };
        }
        case 'install': {
            return asked.root ? installed(held, id) : { exit: 1, output: raisedItsOwnSudo };
        }
        default: {
            return undefined;
        }
    }
}
