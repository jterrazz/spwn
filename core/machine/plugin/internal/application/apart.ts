import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { shownAddress } from '../../../../kernel/secret/address.ts';
import type { InstalledIf, Manifest } from '../../../../plugin/manifest.ts';
import type { Apart } from '../../contract/apart.ts';
import type { Install } from '../../contract/documents.ts';
import { mas, namedApps } from '../domain/providers/mas.ts';
import { inC } from '../domain/spoken.ts';
import { lookup, saysAbsent } from './held.ts';
import { listing } from './listed.ts';
import { allOf } from './managed.ts';
import { errorOf } from './reading.ts';
import type { Handed } from './reading.ts';

type At = { readonly handed: Handed; readonly machine: Machine };

// value: the apps found, and a sentence when a list could not be read.
type Found = { readonly apps: readonly Apart[]; readonly unread: readonly string[] };

type Candidate = readonly [plugin: string, manifest: Manifest];

const none: Found = { apps: [], unread: [] };

function called(plugin: string, manifest: Manifest): string {
    return manifest.app?.bundle ?? manifest.title ?? plugin.split('/').at(-1) ?? plugin;
}

// invariant: the App Store is asked its list once, whatever the number of apps. A Mac with no mas lists none: Spwn
// installs no app of the App Store without it.
async function bought(
    context: Context,
    machine: Machine,
    candidates: readonly Candidate[],
): Promise<Found> {
    const asks = mas.dump?.asks ?? [];
    const wanted = candidates.filter(([, { app }]) => app?.install?.mas !== undefined);
    if (wanted.length === 0) {
        return none;
    }
    try {
        const held = new Map(
            namedApps(await listing(context, machine, ...asks)).map((one) => [one.id, one]),
        );
        const apps = wanted.flatMap(([plugin, { app }]): readonly Apart[] => {
            const one = held.get(app?.install?.mas ?? '');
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
        return { apps, unread: [] };
    } catch (error) {
        if (saysAbsent(await machine.run(context, ...lookup('mas')).catch(() => undefined))) {
            return none;
        }
        return {
            apps: [],
            unread: [`The apps of the App Store could not be listed: ${errorOf(error).message}`],
        };
    }
}

// value: what macOS says of the package that put a file there: nothing when none did, and a failure when the file is
// not there.
const packageOf = [
    'case "$1" in',
    '    command) p=$(command -v "$2") || exit 1 ;;',
    '    home) p="$HOME/$2" ;;',
    '    *) p=$2 ;;',
    'esac',
    '[ -e "$p" ] || exit 1',
    '/usr/sbin/pkgutil --file-info "$p" || :',
].join('\n');

function signed({ command, path }: InstalledIf): readonly [string, string] | undefined {
    if (path !== undefined) {
        return path.startsWith('~/') ? ['home', path.slice('~/'.length)] : ['path', path];
    }
    return command === undefined ? undefined : ['command', command];
}

// value: the way an app has besides its installer package on a Mac, which may have put it there as well.
function otherWay({ app }: Manifest): boolean {
    return Object.keys(app?.install ?? {}).some((key) => key !== 'pkg' && key !== 'apt');
}

// value: the package macOS names for a file, by its id and its version.
type Package = { readonly id: string | undefined; readonly version: string | undefined };

// value: the package of the file a plugin is seen by, none when the file is not there.
async function packageAt(
    context: Context,
    machine: Machine,
    sign: readonly [string, string],
): Promise<Package | undefined> {
    const ran = await machine
        .run(context, ...inC(['/bin/sh', '-c', packageOf, 'sh', ...sign]))
        .catch(() => undefined);
    return ran?.exit === 0
        ? {
              id: /^pkgid: (?<id>\S+)$/mu.exec(ran.output)?.groups?.id,
              version: /^pkg-version: (?<version>\S+)$/mu.exec(ran.output)?.groups?.version,
          }
        : undefined;
}

// invariant: an app is said to come from a package only when macOS names that package. One seen that macOS names none
// for is listed when a package is its plugin's only way, its origin said unknown.
async function packaged(
    context: Context,
    machine: Machine,
    [plugin, manifest]: Candidate,
): Promise<readonly Apart[]> {
    const pkg = manifest.app?.install?.pkg;
    const sign = signed(manifest.app?.['installed-if'] ?? {});
    if (pkg === undefined || sign === undefined) {
        return [];
    }
    const held = await packageAt(context, machine, sign);
    if (held === undefined || (held.id === undefined && otherWay(manifest))) {
        return [];
    }
    const from =
        held.id === undefined
            ? 'not known: macOS names no installer package for it'
            : `the installer package ${held.id}`;
    return [
        {
            from,
            name: called(plugin, manifest),
            plugin,
            remove: 'follow what its maker says: macOS cannot remove an installer package',
            update: `use its own update, or install the package of its maker again: ${shownAddress(pkg.url)}`,
            ...(held.version === undefined ? {} : { version: held.version }),
        },
    ];
}

// invariant: Spwn keeps no record of these apps, so it reads them from the Mac each time and never says who installed
// them: every app a plugin of the Library installs by the App Store or an installer package, found on that Mac, and
// held by no record. It reads as the user and changes nothing. A machine that is no Mac is asked nothing.
export async function appsApart(
    context: Context,
    { handed, machine }: At,
    records: readonly Install[],
    only?: readonly string[],
): Promise<Found> {
    if (machine.facts().system !== 'macos') {
        return none;
    }
    const all = await allOf(context, handed.library).catch(() => undefined);
    const candidates = [...(all?.read ?? [])].filter(
        ([plugin, { app }]) =>
            (app?.install?.mas !== undefined || app?.install?.pkg !== undefined) &&
            (only === undefined || only.includes(plugin)) &&
            !records.some((record) => record.plugin === plugin),
    );
    const store = await bought(context, machine, candidates);
    const apps = [...store.apps];
    for (const one of candidates) {
        if (!apps.some(({ plugin }) => plugin === one[0])) {
            apps.push(...(await packaged(context, machine, one)));
        }
    }
    return { apps, unread: store.unread };
}

export function saidApart({ from, name, plugin, remove, update, version }: Apart): string {
    const at = version === undefined ? '' : ` ${version}`;
    return `${plugin}: ${name}${at} stays. It comes from ${from}, and Spwn can install it but neither update nor remove it. To update it, ${update}. To remove it, ${remove}`;
}
