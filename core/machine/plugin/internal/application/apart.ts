import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { shownAddress } from '../../../../kernel/secret/address.ts';
import type { InstalledIf, Manifest } from '../../../../plugin/manifest.ts';
import type { Apart } from '../../contract/apart.ts';
import type { Install } from '../../contract/documents.ts';
import { silent } from '../../contract/modes.ts';
import { fileAnswer, fileInfo, plain } from '../domain/packaged.ts';
import type { Package } from '../domain/packaged.ts';
import { mas, namedApps } from '../domain/providers/mas.ts';
import { inC } from '../domain/spoken.ts';
import { followedPolicies } from './followed.ts';
import { lookup, saysAbsent } from './held.ts';
import { allOf } from './managed.ts';
import { sourcedNames } from './naming.ts';
import { errorOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { probed } from './system.ts';

// value: how long mas and pkgutil are given to answer, in milliseconds, each asked beside the others.
export const answering = 5000;

type At = { readonly handed: Handed; readonly machine: Machine };

// value: the apps found; a sentence for each list that was not read; and the plugins that list would have said.
type Found = {
    readonly apps: readonly Apart[];
    readonly missed: readonly string[];
    readonly unread: readonly string[];
};

type Candidate = readonly [plugin: string, manifest: Manifest];

const none: Found = { apps: [], missed: [], unread: [] };

function called(plugin: string, manifest: Manifest): string {
    return manifest.app?.bundle ?? manifest.title ?? plugin.split('/').at(-1) ?? plugin;
}

// invariant: what was not read is never none: the list is named, with why, on one line.
function unreadOf(what: string, why: string, missed: readonly string[]): Found {
    const line = plain(why).split('\n')[0]?.trim().slice(0, 200) ?? '';
    return { apps: [], missed, unread: [`Not read: ${what}: ${line}`] };
}

// value: what a program answered in its time, or why there is no answer.
async function answerOf(
    context: Context,
    { handed, machine }: At,
    program: string,
    words: readonly string[],
): Promise<Ran | string> {
    try {
        const ran = await probed(context, machine, inC([...words]), {
            time: answering,
            wait: handed.wait,
        });
        const says = plain(ran.errors ?? '').trim();
        return ran.exit === 0
            ? ran
            : `${program} ended with ${String(ran.exit)}${says === '' ? '' : `, saying ${says}`}`;
    } catch (error) {
        const read = errorOf(error);
        return read.message.startsWith(silent.code)
            ? `${program} gave no answer in ${String(answering / 1000)} seconds`
            : `${program} could not run: ${read.message}`;
    }
}

const theStore = 'the apps of the App Store';

// invariant: the App Store is asked its list once, whatever the number of apps. A Mac with no mas is told apart from
// one whose mas fails, and a list with a line that reads as no app is not a whole one. A Mac with no mas says so only
// where an app of the App Store is concerned.
async function bought(
    context: Context,
    at: At,
    candidates: readonly Candidate[],
    concerned: (plugins: readonly string[]) => Promise<boolean>,
): Promise<Found> {
    const wanted = candidates.filter(([, { app }]) => app?.install?.mas !== undefined);
    if (wanted.length === 0) {
        return none;
    }
    const missed = wanted.map(([plugin]) => plugin);
    const answer = await answerOf(context, at, 'mas', mas.dump?.asks ?? []);
    if (typeof answer === 'string') {
        const absent = await probed(context, at.machine, lookup('mas'), {
            time: answering,
            wait: at.handed.wait,
        })
            .then(saysAbsent)
            .catch(() => false);
        if (absent && !(await concerned(missed))) {
            return none;
        }
        const why = absent ? 'mas, which lists them, is not installed' : answer;
        return unreadOf(theStore, why, missed);
    }
    const listed = namedApps(plain(answer.output));
    if (listed === undefined) {
        return unreadOf(theStore, 'mas answered a line that names no app', missed);
    }
    const apps = wanted.flatMap(([plugin, { app }]): readonly Apart[] => {
        const one = listed.find(({ id }) => id === app?.install?.mas);
        return one === undefined
            ? []
            : [
                  {
                      from: 'the App Store',
                      name: one.name,
                      plugin,
                      remove: 'move it from Applications to the Trash',
                      update: 'open the App Store, then Updates',
                      version: one.version,
                  },
              ];
    });
    return { apps, missed: [], unread: [] };
}

// value: what a plugin is seen by, as the script that finds its file reads it.
function signed({ command, path }: InstalledIf): readonly string[] | undefined {
    if (path !== undefined) {
        return ['path', ...path];
    }
    return command === undefined ? undefined : ['command', command];
}

// value: the way an app has besides its installer package on a Mac, which may have put it there as well.
function otherWay({ app }: Manifest): boolean {
    return Object.keys(app?.install ?? {}).some((key) => key !== 'pkg' && key !== 'apt');
}

const unnamed = 'not known';

function rowOf([plugin, manifest]: Candidate, url: string, held: Package): Apart {
    return {
        from: held === 'unnamed' ? unnamed : `the installer package ${held.id}`,
        name: called(plugin, manifest),
        plugin,
        remove: 'follow what its maker says: macOS cannot remove an installer package',
        update: `use its own update, or install the package of its maker again: ${shownAddress(url)}`,
        ...(held === 'unnamed' ? {} : { version: held.version }),
    };
}

// value: what macOS answered of one plugin's package: its row, why it was not read, or neither.
type Read = { readonly one: Candidate; readonly row?: Apart; readonly why?: string };

// invariant: an app is said to come from a package only when macOS names that package. One seen that macOS names none
// for is listed when a package is its plugin's only way, its origin said unknown.
async function packaged(context: Context, at: At, one: Candidate): Promise<Read> {
    const [, { app }] = one;
    const sign = signed(app?.['installed-if'] ?? {});
    if (app?.install?.pkg === undefined || sign === undefined) {
        return { one };
    }
    const asks = ['/bin/sh', '-c', fileInfo, 'sh', ...sign];
    const answer = await answerOf(context, at, 'pkgutil', asks);
    if (typeof answer === 'string') {
        return { one, why: answer };
    }
    const held = fileAnswer(plain(answer.output));
    if (held === undefined) {
        return { one, why: 'pkgutil gave only a part of its answer' };
    }
    return held === 'absent' || (held === 'unnamed' && otherWay(one[1]))
        ? { one }
        : { one, row: rowOf(one, app.install.pkg.url, held) };
}

// value: the packages of the plugins, asked at once, those not read said on one line with the first reason.
async function packages(
    context: Context,
    at: At,
    candidates: readonly Candidate[],
): Promise<Found> {
    const read = await Promise.all(candidates.map(async (one) => await packaged(context, at, one)));
    const lost = read.filter(({ why }) => why !== undefined);
    const names = lost.map(({ one }) => called(...one)).join(', ');
    const { missed, unread } =
        lost.length === 0
            ? none
            : unreadOf(
                  `the installer packages of ${names}`,
                  lost[0]?.why ?? '',
                  lost.map(({ one }) => one[0]),
              );
    return { apps: read.flatMap(({ row }) => row ?? []), missed, unread };
}

// value: whether one of the plugins is named by the Machinefile the machine follows, or asked for by a plugin installed on
// it. A file that cannot be read may name one.
async function askedFor(
    context: Context,
    { handed, machine }: At,
    installed: readonly (Manifest | undefined)[],
    plugins: readonly string[],
): Promise<boolean> {
    try {
        const policies = await followedPolicies(context, handed, machine);
        const named = [
            ...installed.flatMap((manifest) => manifest?.requires ?? []),
            ...((await policies?.files?.()) ?? []),
        ];
        const whole = await sourcedNames(context, handed.library, named.join(' '));
        return whole.some((name) => plugins.includes(name));
    } catch {
        return true;
    }
}

// invariant: Spwn keeps no record of these apps, so it reads them from the Mac each time and never says who installed
// them: every app a plugin of the Library installs by the App Store or an installer package, found on that Mac, and
// held by no record. It reads as the user, everything at once, and changes nothing. A machine that is no Mac is asked
// nothing.
export async function appsApart(
    context: Context,
    at: At,
    records: readonly Install[],
    only?: readonly string[],
): Promise<Found> {
    if (at.machine.facts().system !== 'macos') {
        return none;
    }
    const all = await allOf(context, at.handed.library).catch(() => undefined);
    const candidates = [...(all?.read ?? [])].filter(
        ([plugin, { app }]) =>
            (app?.install?.mas !== undefined || app?.install?.pkg !== undefined) &&
            (only === undefined || only.includes(plugin)) &&
            !records.some((record) => record.plugin === plugin),
    );
    const [store, others] = await Promise.all([
        bought(
            context,
            at,
            candidates,
            async (plugins) =>
                only !== undefined ||
                (await askedFor(
                    context,
                    at,
                    records.map(({ plugin }) => all?.read.get(plugin)),
                    plugins,
                )),
        ),
        packages(context, at, candidates),
    ]);
    const inStore = new Set(store.apps.map(({ plugin }) => plugin));
    return {
        apps: [...store.apps, ...others.apps.filter(({ plugin }) => !inStore.has(plugin))],
        missed: [...store.missed, ...others.missed],
        unread: [...store.unread, ...others.unread],
    };
}

export function saidApart({ from, name, plugin, remove, update, version }: Apart): string {
    const at = version === undefined ? '' : ` ${version}`;
    const origin = from === unnamed ? 'macOS names no package for it' : `It comes from ${from}`;
    return `${plugin}: ${name}${at} stays. ${origin}, and Spwn can install it but neither update nor remove it. To update it, ${update}. To remove it, ${remove}`;
}
