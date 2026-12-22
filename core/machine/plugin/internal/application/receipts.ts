import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { unsure } from '../domain/record.ts';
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
    if (commandsOf(way) === undefined) {
        return undefined;
    }
    const script = way === 'apt' ? apt : homebrew;
    const ran = await machine
        .run(context, ...inC(['/bin/sh', '-ec', script, 'sh', way, name]))
        .catch(() => undefined);
    const id = ran?.output.trim() ?? '';
    return ran?.exit === 0 && /^[\w.+~:-]+\n\d+:\d+\.\d{9}$/u.test(id) ? id : undefined;
}

const commands = {
    apt: {
        repair: 'sudo apt-get remove',
        update: { says: 'sudo apt-get install --only-upgrade' },
    },
    brew: {
        repair: 'brew uninstall --formula',
        update: { says: 'brew upgrade --formula' },
    },
    cask: { repair: 'brew uninstall --cask', update: { says: 'brew upgrade --cask' } },
};

const unknown = 'no receipt, so Spwn does not know who installed it';

function commandsOf(way: string): (typeof commands)['apt'] | undefined {
    return way === 'apt' || way === 'brew' || way === 'cask' ? commands[way] : undefined;
}

function manual(way: string, name: string, why = unknown): string {
    const by = commandsOf(way);
    return by === undefined ? why : `${why}. To remove it yourself, run \`${by.repair} ${name}\``;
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
    if (!record) {
        return [];
    }
    return unsure(record).map(
        (name) => `${record.plugin}: leave ${name} on removal, ${manual(record.way, name)}`,
    );
}

const first =
    'it was there when this plugin was installed, and Spwn does not know who installed it';

// value: why a copy cannot be said to be the one Spwn installed, as a sentence of one copy, then of several.
const whys = {
    changed: ['the installed copy changed', 'the installed copies changed'],
    first: [
        first,
        'they were there before their plugins, and Spwn does not know who installed them',
    ],
    unknown: [unknown, 'no receipt, so Spwn does not know who installed them'],
    unreadable: [
        'the installed copy is missing or its receipt is unreadable',
        'the installed copies are missing or their receipts are unreadable',
    ],
} as const;

export type Why = 'unsure' | keyof typeof whys;

export async function whyLeft(
    context: Context,
    machine: Machine,
    record: Install,
    name: string,
): Promise<undefined | Why> {
    const receipt = record.receipts?.find((one) => one.name === name);
    if (!receipt) {
        if (unsure(record).includes(name)) {
            return 'unsure';
        }
        return heldBy(record).includes(name) ? 'first' : 'unknown';
    }
    const now = await copyOf(context, machine, record.way, name);
    if (now === undefined) {
        return 'unreadable';
    }
    return now === receipt.copy ? undefined : 'changed';
}

// invariant: a copy a person confirmed for updates is never removed: no receipt of an install says it is Spwn's.
export async function leftBecause(
    context: Context,
    machine: Machine,
    record: Install,
    name: string,
): Promise<string | undefined> {
    const why = await whyLeft(context, machine, record, name);
    if (why === 'unknown' || why === 'unsure') {
        return manual(record.way, name);
    }
    if (why !== undefined) {
        return whys[why][0];
    }
    return record.receipts?.find((one) => one.name === name)?.confirmed === true
        ? manual(record.way, name, 'it was confirmed for updates only')
        : undefined;
}

// value: a copy an update leaves, by the plugin that names it and its manager, and why.
export type LeftCopy = {
    readonly name: string;
    readonly plugin: string;
    readonly way: string;
    readonly why: Why;
};

// value: the sentence of the copies Spwn installed before it kept receipts, which wait for a person.
function waits(old: readonly LeftCopy[]): string {
    const names = [...new Set(old.map((one) => `${one.name} (${one.way})`))].join(', ');
    return `Spwn installed ${names} before it kept receipts, so an update leaves what it cannot tell from another copy. Apply the file by day, or install again with the digest of the plan, to confirm that these copies are still its own: it then updates them again`;
}

// invariant: what an update leaves is said in one sentence for each manager and reason, however many copies it is.
export function saidLeft(left: readonly LeftCopy[]): readonly string[] {
    const old = left.filter((one) => one.why === 'unsure');
    const groups = new Map<string, LeftCopy[]>();
    for (const one of left.filter(({ why }) => why !== 'unsure')) {
        const key = `${one.way} ${one.why}`;
        groups.set(key, [...(groups.get(key) ?? []), one]);
    }
    const said = [...groups.values()].map((group) => {
        const [{ way, why } = { way: '', why: 'unknown' as const }] = group;
        const names = [...new Set(group.map((one) => one.name))];
        const plugins = [...new Set(group.map((one) => one.plugin))].join(', ');
        const several = names.length > 1;
        const reason = why === 'unsure' ? '' : whys[why][several ? 1 : 0];
        const by = commandsOf(way);
        const it = several ? 'them' : 'it';
        const act =
            why === 'first'
                ? `To update ${it} yourself, run \`${by?.update.says ?? ''} ${names.join(' ')}\``
                : `To give ${it} to Spwn, run \`${by?.repair ?? ''} ${names.join(' ')}\`, then apply`;
        const all = `${plugins}: left ${names.join(', ')}, ${reason}`;
        return by === undefined ? all : `${all}. ${act}`;
    });
    return [...said, ...(old.length === 0 ? [] : [waits(old)])];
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
