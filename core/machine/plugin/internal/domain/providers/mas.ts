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

// invariant: an App Store that says no account is signed in is `out`; any other answer says nothing.
function signedOut(output: string): boolean {
    return output.toLowerCase().includes('not signed in');
}

// value: mas, the App Store of a Mac on the command line: an app named by its id, installed as the user into
// `/Applications` at the version the App Store answers now, its only one, and brought up to date the same way. It
// takes nothing back: removing an app of the App Store asks root of mas, and no plan of Spwn names that yet. It signs
// into nothing and never buys (`mas purchase` is never asked): it installs only what the signed-in account owns, and an
// App Store signed out refuses the plan (`account`); a mas that cannot say leaves the step to say what it answers. It
// keeps no record, as Bun, uv and mise keep none: a record of mas would move the shape of the memory, a release of its
// own; what it holds is read from `mas list`.
export const mas: Provider = {
    account: { asks: ['mas', 'account'], out: signedOut },
    can: { batch: false, behind: true, root: 'never', versions: 'latest' },
    detect: ['mas', 'version'],
    dump: { asks: ['mas', 'list'], holds: listed },
    exact: { asks: (name) => ['mas', 'info', name], holds },
    install: ({ pkg, plugin, version }) =>
        writes(
            `install the app ${exactly(pkg, version)} of the App Store for ${plugin}`,
            ['mas', 'install', pkg],
            ...written,
        ),
    key: 'mas',
    later: (pkg, plugin, checked) =>
        writes(
            `install the app ${pkg} of the App Store for ${plugin}${checked}`,
            ['mas', 'install', pkg],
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
            ['mas', 'upgrade', pkg],
            ...written,
        ),
    writes: written,
};
