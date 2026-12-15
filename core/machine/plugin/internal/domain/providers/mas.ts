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

// value: mas told words through a shell that hands its errors to its output, where a machine's run keeps them: mas
// prints every failure on its errors alone, `Error: <what>`.
function told(...words: readonly string[]): readonly string[] {
    return ['/bin/sh', '-c', 'exec mas "$@" 2>&1', 'mas', ...words];
}

// invariant: `mas account` says no account is signed in only by the words `not signed in`. From macOS 12 mas 1.8.5
// to 4.x answer `This command is not supported on this macOS version` and mas 5 and later knows no `account` at all
// (mas-cli issue #417): either is no answer, the account unknown, and the step's own failure says it (`refused`).
function signedOut(output: string): boolean {
    const said = output.toLowerCase();
    return said.includes('not signed in') && !said.includes('not supported');
}

// invariant: an install or an upgrade mas failed says no account is signed in when its words do: mas's own
// `Not signed in`, or the App Store's refusal it carries after `Download request failed:` / `Download failed:`,
// which names signing in, an Apple Account or an Apple ID, or authentication. Any other failure is the step's own.
function refusedSignedOut(output: string): boolean {
    return /not signed in|sign(?:ed)? ?in|apple account|apple id|authenticat/iu.test(output);
}

// value: mas, the App Store of a Mac on the command line: an app named by its id, installed as the user into
// `/Applications` at the version the App Store answers now, its only one, and brought up to date the same way. It
// takes nothing back: removing an app of the App Store asks root of mas, and no plan of Spwn names that yet. It signs
// into nothing and never buys (`mas purchase` is never asked): it installs only what the signed-in account owns, and an
// App Store that says it is signed out refuses the plan (`account`), and one that cannot say, every macOS from 12,
// refuses at the first install or upgrade that fails for it, before any step after it runs. Its steps hand mas's
// errors to their output, where that failure is read. It
// keeps no record, as Bun, uv and mise keep none: a record of mas would move the shape of the memory, a release of its
// own; what it holds is read from `mas list`.
export const mas: Provider = {
    account: { asks: told('account'), out: signedOut, refused: refusedSignedOut },
    can: { batch: false, behind: true, root: 'never', versions: 'latest' },
    detect: ['mas', 'version'],
    dump: { asks: ['mas', 'list'], holds: listed },
    exact: { asks: (name) => ['mas', 'info', name], holds },
    install: ({ pkg, plugin, version }) =>
        writes(
            `install the app ${exactly(pkg, version)} of the App Store for ${plugin}`,
            told('install', pkg),
            ...written,
        ),
    key: 'mas',
    later: (pkg, plugin, checked) =>
        writes(
            `install the app ${pkg} of the App Store for ${plugin}${checked}`,
            told('install', pkg),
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
            told('upgrade', pkg),
            ...written,
        ),
    writes: written,
};
