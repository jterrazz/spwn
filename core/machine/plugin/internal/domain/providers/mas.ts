import { writes } from '../../../../../kernel/step/step.ts';
import type { Dumped, Provider } from '../../../contract/provider.ts';
import { exactly, lines } from './read.ts';

const written = ['/Applications'];

// value: an app of the App Store as mas lists it, one line `<id>  <name>  (<version>)`, its name with spaces in it.
const listedLine = /^(?<id>\d+)\s+.*\((?<version>[^()\s]+)\)$/u;

// value: the version the App Store holds an app at, when `mas info` answers that very id: its first line is the app's
// name, its version and its price in brackets, and its address ends in `id<the id>`; another id, or no app, answers
// none.
function holds(name: string, output: string): string {
    const [first = ''] = lines(output);
    const read = /^(?<title>.+) (?<version>\S+) \[[^\]]*\]$/u.exec(first)?.groups;
    return read === undefined || !new RegExp(`/id${name}(?!\\d)`, 'u').test(output)
        ? ''
        : (read.version ?? '');
}

// value: the apps mas lists as installed from the App Store, each by its id and the version it holds.
function listed(output: string): readonly Dumped[] {
    return lines(output).flatMap((line) => {
        const read = listedLine.exec(line)?.groups;
        return read?.id === undefined ? [] : [{ name: read.id, version: read.version }];
    });
}

// value: mas told words through a shell that hands its errors, all mas prints on failing, to the output a run keeps.
const told = (...words: readonly string[]): readonly string[] => [
    '/bin/sh',
    '-c',
    'exec mas "$@" 2>&1',
    'mas',
    ...words,
];

// value: the folders mas is found in when it runs as root, whose PATH holds the system's folders alone: Homebrew's on
// Apple silicon then on Intel, then the system's own.
const rootFolders = '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin';

// value: mas told words as root, through the same shell, mas found in Homebrew's folders.
const toldAsRoot = (...words: readonly string[]): readonly string[] => [
    '/bin/sh',
    '-c',
    `PATH=${rootFolders}; export PATH; exec mas "$@" 2>&1`,
    'mas',
    ...words,
];

// value: `mas account` saying no account is signed in, not that it cannot say (macOS 12 on, mas-cli issue #417).
const signedOut = (output: string): boolean =>
    /not signed in/iu.test(output) && !/not supported/iu.test(output);

// value: the words of signing in an install or an upgrade mas failed carries, its own or the App Store's.
const refusedSignedOut = (output: string): boolean =>
    /not signed in|sign(?:ed)? ?in|apple account|apple id|authenticat/iu.test(output);

// invariant: an install or an upgrade by mas is an admin step. mas 7 (`AppStoreAction.apps`, `Sudo.swift`) runs
// `install` and `update` as root alone: asked as the user it starts `/usr/bin/sudo mas <verb> --force <ids>` itself,
// with the sudo credentials it finds or a password it asks, and leaves those credentials valid once it ends. So Spwn
// runs it as root itself, named in the plan and given by the plan's one authorization (ADR-027), never as the user:
// mas, seeing root, starts no sudo, and acts for the user sudo names (`SUDO_UID`). The night, which takes no admin
// step, leaves it, behind and needing a person.
// value: mas, the App Store of a Mac on the command line: an app named by its id, installed into `/Applications` at
// the version the App Store answers now, its only one, and brought up to date the same way. It takes nothing back:
// removing an app of the App Store asks root of mas, and no plan of Spwn names that yet. It signs into nothing and
// never buys (`mas purchase` is never asked): it installs only what the signed-in account owns. An App Store whose `mas
// account`, asked as the user, says it is signed out refuses the plan (`account.out`). From macOS 12 mas 1.8.5 to 4.x
// answer that `account` is not supported and mas 5 and later knows no `account` at all: the account is then unknown,
// and the first install or upgrade that fails with words of signing in (`account.refused`: mas's own `Not signed in`,
// or the App Store's refusal mas carries after `Download request failed:`) is the same refusal, before any step after
// it runs. Its steps hand mas's errors to their output, where that failure is read. It keeps no record, as Bun, uv and
// mise keep none: a record of mas would move the shape of the memory, a release of its own; what it holds is read from
// `mas list`.
export const mas: Provider = {
    account: { asks: told('account'), out: signedOut, refused: refusedSignedOut },
    can: { batch: false, behind: true, root: 'install', versions: 'latest' },
    detect: ['mas', 'version'],
    dump: { asks: ['mas', 'list'], holds: listed },
    exact: { asks: (name) => ['mas', 'info', name], holds },
    install: ({ pkg, plugin, version }) =>
        writes(
            `install the app ${exactly(pkg, version)} of the App Store for ${plugin}`,
            toldAsRoot('install', pkg),
            ...written,
        ),
    key: 'mas',
    later: (pkg, plugin, checked) =>
        writes(
            `install the app ${pkg} of the App Store for ${plugin}${checked}`,
            toldAsRoot('install', pkg),
            ...written,
        ),
    one: 'app',
    rank: 12,
    records: false,
    runs: { os: ['macos'] },
    says: 'the App Store',
    update: ({ pkg, plugin, version }) =>
        writes(
            `update the app ${exactly(pkg, version)} of the App Store for ${plugin}`,
            toldAsRoot('upgrade', pkg),
            ...written,
        ),
    writes: written,
};
