import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { inC } from '../domain/spoken.ts';
import type { Exact } from './exact.ts';
import type { Act, Notice } from './planning.ts';

// invariant: success can mean already installed. An unrecognized or missing summary grants no receipt.
export function installedBy(exact: Exact, ran: Ran, update: boolean): boolean {
    const { name, version, way } = exact;
    const lines = [ran.output, ran.errors ?? ''].join('\n').split(/\r?\n/u);
    if (way === 'apt') {
        const unpack = `Unpacking ${name} (${version})`;
        const plain = lines.map((line) => line.replace(/(?<=^Unpacking [^ :]+):\S+/u, ''));
        return plain.some(
            (line) => line === `${unpack} ...` || (update && line.startsWith(`${unpack} over (`)),
        );
    }
    if (way === 'cask') {
        const summary = `${name} was successfully ${update ? 'upgraded' : 'installed'}!`;
        return lines.some((line) => line === summary || line.endsWith(` ${summary}`));
    }
    return lines.some((line) => {
        const keg = line.split(`/Cellar/${name}/`)[1] ?? '';
        return /^[^/:]+: [0-9,]+ files?\b/u.test(keg);
    });
}

// invariant: neither a version, an integer install time nor a reusable inode alone identifies a copy. The time is
// read from the epoch and the device left out, since a time zone or a reboot changes them under the same copy.
const dollar = '$';
const apt = [
    `row=$(dpkg-query -W -f='${dollar}{binary:Package} ${dollar}{Version}\\n' "$2")`,
    'set -- "$2" $row',
    `[ "$#" = 3 ] && [ "${dollar}{2%%:*}" = "$1" ] || exit 1`,
    'file="/var/lib/dpkg/info/$2.list"',
    'test -f "$file" && test -r "$file" || exit 1',
    'echo "$3"',
    'stat -c "%i:%.9Z" -- "$file"',
].join('\n');

const homebrew = [
    'if [ "$1" = cask ]; then',
    '    root=$(brew --caskroom)',
    '    file="$root/$2/.metadata/INSTALL_RECEIPT.json"',
    'else',
    '    root=$(brew --cellar)',
    '    set -- "$root/$2"/*',
    '    test "$#" = 1',
    '    file="$1/INSTALL_RECEIPT.json"',
    'fi',
    'test -f "$file" && test ! -L "$file" || exit 1',
    '/usr/bin/plutil -extract time raw -expect integer -o - "$file"',
    '/usr/bin/stat -f "%i:%.9Fc" "$file"',
].join('\n');

export async function copyOf(
    context: Context,
    machine: Machine,
    way: string,
    name: string,
): Promise<string | undefined> {
    const script = way === 'apt' ? apt : homebrew;
    const ran = await machine
        .run(context, ...inC(['/bin/sh', '-ec', script, 'sh', way, name]))
        .catch(() => undefined);
    const id = ran?.output.trim() ?? '';
    return ran?.exit === 0 && /^[\w.+~:-]+\n\d+:\d+\.\d{9}$/u.test(id) ? id : undefined;
}

const commands = {
    apt: { repair: 'sudo apt-get remove' },
    brew: { repair: 'brew uninstall --formula' },
    cask: { repair: 'brew uninstall --cask' },
};

const unknown = 'no receipt, so Spwn does not know who installed it';

function repairOf(way: string, name: string): string | undefined {
    return way === 'apt' || way === 'brew' || way === 'cask'
        ? `\`${commands[way].repair} ${name}\``
        : undefined;
}

function manual(way: string, name: string, why = unknown): string {
    const repair = repairOf(way, name);
    return repair === undefined ? why : `${why}. To remove it yourself, run ${repair}`;
}

// value: the names the machine held before this plugin. An old record says it by leaving them out of what it added.
export function heldBy(record: Install): readonly string[] {
    const old = record.receipts === undefined && record.begun !== true;
    return record.before ?? (old ? record.names.filter((one) => !record.added.includes(one)) : []);
}

// value: whether an unfinished move of the plugin asked that manager for a name, so nothing says it was there before.
function movedTo(at: Install | undefined, way: string, name: string): boolean {
    return at?.elsewhere?.some((one) => one.way === way && one.names.includes(name)) === true;
}

// value: the same for a new record, keeping what an earlier record by the same manager says of a name.
export function heldBefore(
    { names, way }: Pick<Install, 'names' | 'way'>,
    at: Install | undefined,
    inventory: undefined | { readonly installed: (name: string) => boolean },
): readonly string[] {
    return names.filter((name) =>
        at?.way === way && at.names.includes(name)
            ? heldBy(at).includes(name)
            : inventory?.installed(name) === true && !movedTo(at, way, name),
    );
}

export function legacy(record: Install | undefined): readonly string[] {
    if (!record || record.receipts) {
        return [];
    }
    return record.added.map(
        (name) => `${record.plugin}: leave ${name} on removal, ${manual(record.way, name)}`,
    );
}

const first = 'it was there when this plugin was installed, and Spwn does not know who installed it';

async function whyLeft(
    context: Context,
    machine: Machine,
    record: Install,
    name: string,
): Promise<string | undefined> {
    const receipt = record.receipts?.find((one) => one.name === name);
    if (!receipt) {
        return heldBy(record).includes(name) ? first : unknown;
    }
    const now = await copyOf(context, machine, record.way, name);
    if (now === undefined) {
        return 'the installed copy is missing or its receipt is unreadable';
    }
    return now === receipt.copy ? undefined : 'the installed copy changed';
}

export async function leftBecause(
    context: Context,
    machine: Machine,
    record: Install,
    name: string,
): Promise<string | undefined> {
    const why = await whyLeft(context, machine, record, name);
    return why === unknown ? manual(record.way, name) : why;
}

// value: why an update leaves a copy, and how its owner hands it over; a package that was there first is only left.
export async function notUpdated(
    context: Context,
    machine: Machine,
    record: Install,
    name: string,
): Promise<string | undefined> {
    const why = await whyLeft(context, machine, record, name);
    const repair = repairOf(record.way, name);
    return why === undefined || why === first || repair === undefined
        ? why
        : `${why}. To give it to Spwn, run ${repair}, then apply`;
}

// value: a package a removal leaves, by its manager and name, and what is said of it.
export type Left = Notice & { readonly pkg: string };

// value: what a removal says of the copies a move left by another manager, each only while it can be read there.
async function behind(context: Context, machine: Machine, record: Install): Promise<Left[]> {
    const left: Left[] = [];
    for (const { names, receipts, way } of record.elsewhere ?? []) {
        for (const name of names) {
            const now = await copyOf(context, machine, way, name);
            const ours = receipts.some((one) => one.name === name && one.copy === now);
            if (now !== undefined) {
                const why = manual(way, name, ours ? 'an unfinished move left it' : unknown);
                const says = `${record.plugin}: left ${name} by ${way}, ${why}`;
                left.push({ pkg: `${way}:${name}`, plugin: record.plugin, says });
            }
        }
    }
    return left;
}

export async function copies(
    context: Context,
    machine: Machine,
    record: Install,
    needed: (name: string) => boolean,
): Promise<{ readonly taken: readonly string[]; readonly stays: readonly Left[] }> {
    const { added, names, plugin, way } = record;
    const taken: string[] = [];
    const stays: Left[] = [];
    for (const name of way === 'script' ? [] : new Set([...names, ...added])) {
        const why = needed(name)
            ? 'another plugin needs it'
            : await leftBecause(context, machine, record, name);
        if (why === undefined) {
            taken.push(name);
        } else {
            stays.push({ pkg: `${way}:${name}`, plugin, says: `${plugin}: left ${name}, ${why}` });
        }
    }
    return { taken, stays: [...stays, ...(await behind(context, machine, record))] };
}

// invariant: a package one record takes back in this call is never also said to be left by another.
export function unlessTaken(left: readonly Left[], acts: readonly Act[]): readonly Notice[] {
    const gone = new Set(
        acts.flatMap(({ taking }) => taking?.names.map((name) => `${taking.record.way}:${name}`)),
    );
    return left.filter((one) => !gone.has(one.pkg)).map(({ plugin, says }) => ({ plugin, says }));
}
