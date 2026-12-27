import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { brewed } from '../domain/method.ts';
import { providerOf } from '../domain/providers/registry.ts';
import { unsure } from '../domain/record.ts';
import { needing, simulation, widened } from '../domain/simulation.ts';
import { inC } from '../domain/spoken.ts';
import type { Exact } from './exact.ts';
import { inventoryOf } from './held.ts';
import { byHand } from './identity.ts';
import type { Act, Notice } from './planning.ts';
import type { Left, LeftCopy } from './receipts.ts';

// value: why a copy is left, as a sentence of one copy, then of several.
const whys = {
    apart: [
        'the global packages of its manager and the files it keeps of them do not agree, so an update could touch the others',
        'the global packages of their manager and the files it keeps of them do not agree, so an update could touch the others',
    ],
    asked: [
        'its manager kept it: another of its files asks for it, or a program still runs from it',
        'their manager kept them: another of its files asks for them, or a program still runs from them',
    ],
    changed: ['the installed copy changed', 'the installed copies changed'],
    confirmed: ['it was confirmed for updates only', 'they were confirmed for updates only'],
    closed: [
        'its manager cannot write its folder of commands',
        'their manager cannot write its folder of commands',
    ],
    crowded: [
        'a command of the new version is already there as something else',
        'commands of the new versions are already there as something else',
    ],
    first: [
        'it was there when this plugin was installed, and Spwn does not know who installed it',
        'they were there before their plugins, and Spwn does not know who installed them',
    ],
    needed: ['another plugin needs it', 'other plugins need them'],
    seen: [
        'it is on the machine, and Spwn does not know who installed it',
        'they are on the machine, and Spwn does not know who installed them',
    ],
    unclear: [
        'its manager does not say which commands the new version brings',
        'their manager does not say which commands the new versions bring',
    ],
    unfinished: ['an unfinished move left it', 'an unfinished move left them'],
    unknown: [
        'no receipt, so Spwn does not know who installed it',
        'no receipt, so Spwn does not know who installed them',
    ],
    unlinked: [
        'the new version brings a command, and nothing can be written in ~/.local/bin, where a shell finds it',
        'the new versions bring commands, and nothing can be written in ~/.local/bin, where a shell finds them',
    ],
    unreadable: [
        'the installed copy is missing or its receipt is unreadable',
        'the installed copies are missing or their receipts are unreadable',
    ],
} as const;

export type Why = 'unsure' | keyof typeof whys;

export function reasonOf(why: Why, several = false): string {
    return whys[why === 'unsure' ? 'unknown' : why][several ? 1 : 0];
}

// value: what a removal by hand would take besides the names, as the manager says it now; none when it cannot say.
async function widerOf(
    context: Context,
    machine: Machine,
    way: string,
    names: readonly string[],
): Promise<readonly string[] | undefined> {
    const ask = async (words: readonly string[]): Promise<string | undefined> => {
        const ran = await machine.run(context, ...inC(words)).catch(() => undefined);
        return ran?.exit === 0 ? ran.output : undefined;
    };
    if (way === 'apt') {
        const said = await ask(simulation(way, names));
        return said === undefined ? undefined : widened(said, names);
    }
    const wider = new Set<string>();
    for (const name of way === 'brew' ? names : []) {
        const said = await ask(['brew', 'uses', '--installed', '--recursive', name]);
        if (said === undefined) {
            return undefined;
        }
        for (const one of needing(said).filter((each) => !names.includes(each))) {
            wider.add(one);
        }
    }
    return [...wider];
}

// value: the names a command to remove by hand is given: a manager of several versions refuses a name it holds two
// versions of, so each is named with every version that meets it.
async function metBy(
    context: Context,
    machine: Machine,
    way: string,
    names: readonly string[],
): Promise<readonly string[]> {
    if (providerOf(way)?.globals?.meets === undefined) {
        return names;
    }
    const held = await inventoryOf(context, machine, way).catch(() => undefined);
    return names.flatMap((name) => held?.whole?.(name) ?? [name]);
}

// invariant: an advice never takes away more than it names: what else a removal would take is in its command and in its
// words, and with no answer from the manager there is no command.
async function removing(
    context: Context,
    machine: Machine,
    {
        names,
        purpose,
        way,
    }: Readonly<Record<'purpose' | 'way', string>> & { names: readonly string[] },
): Promise<string> {
    const wider = await widerOf(context, machine, way, names);
    if (wider === undefined) {
        return `Spwn could not read what else goes with ${names.join(', ')}, so it names no command to remove ${names.length > 1 ? 'them' : 'it'}`;
    }
    const all = [...names, ...wider];
    if (wider.length === 0) {
        const whole = await metBy(context, machine, way, names);
        return `${purpose}, run \`${byHand(way, whole)?.repair ?? ''}\``;
    }
    const command = brewed(way) ? `brew uninstall ${all.join(' ')}` : byHand(way, all)?.repair;
    return `${purpose}, run \`${command ?? ''}\`, which also removes ${wider.join(', ')}`;
}

// value: what a person can do of the copies an update leaves: update them, bring them back, or give them to Spwn.
async function choice(
    context: Context,
    machine: Machine,
    {
        names,
        way,
        why,
    }: { readonly names: readonly string[]; readonly way: string; readonly why: Why },
): Promise<string> {
    const it = names.length > 1 ? 'them' : 'it';
    const update = `To update ${it} yourself, run \`${byHand(way, names)?.update ?? ''}\``;
    if (why === 'first') {
        return update;
    }
    if (why === 'unreadable') {
        return names.length > 1
            ? 'If they are missing, an apply brings them back'
            : 'If it is missing, an apply brings it back';
    }
    const purpose = `To give ${it} to Spwn`;
    const said = await removing(context, machine, { names, purpose, way });
    const give = said.startsWith(purpose) ? `${said}, then apply` : said;
    return why === 'seen' ? `${update}. ${give}` : give;
}

// value: copies left for one reason by one manager, as one sentence says them.
function grouped<Each extends Left>(left: readonly Each[]): readonly (readonly Each[])[] {
    const groups = new Map<string, Each[]>();
    for (const one of left) {
        const key = `${one.way} ${one.why} ${String(one.moved ?? false)}`;
        groups.set(key, [...(groups.get(key) ?? []), one]);
    }
    return [...groups.values()];
}

function namesOf(group: readonly LeftCopy[]): readonly string[] {
    return [...new Set(group.flatMap(({ name, way }) => shownNames({ names: [name], way })))];
}

function pluginsOf(group: readonly LeftCopy[]): string {
    return [...new Set(group.map((one) => one.plugin))].join(', ');
}

// value: the sentence of the copies Spwn installed before it kept receipts, which wait for a person.
function waits(old: readonly LeftCopy[]): string {
    const names = [...new Set(old.map((one) => `${namesOf([one]).join('')} (${one.way})`))].join(
        ', ',
    );
    return `Spwn installed ${names} before it kept receipts, so an update leaves what it cannot tell from another copy. Apply the file by day, or install again with the digest of the plan, to confirm that these copies are still its own: it then updates them again`;
}

// value: the reasons no command of Spwn's settles, which a person looks into.
const unsettled: ReadonlySet<Why> = new Set([
    'apart',
    'asked',
    'closed',
    'crowded',
    'unclear',
    'unlinked',
]);

// invariant: what an update leaves is said in one sentence for each manager and reason, however many copies it is.
export async function saidLeft(
    context: Context,
    machine: Machine,
    left: readonly LeftCopy[],
): Promise<readonly string[]> {
    const old = left.filter((one) => one.why === 'unsure');
    const said: string[] = [];
    for (const group of grouped(left.filter(({ why }) => why !== 'unsure'))) {
        const [{ way, why } = { way: '', why: 'unknown' as const }] = group;
        const names = namesOf(group);
        const all = `${pluginsOf(group)}: left ${names.join(', ')}, ${reasonOf(why, names.length > 1)}`;
        said.push(
            byHand(way, names) === undefined || unsettled.has(why)
                ? all
                : `${all}. ${await choice(context, machine, { names, way, why })}`,
        );
    }
    return [...said, ...(old.length === 0 ? [] : [waits(old)])];
}

// invariant: what a plan and its install say of a version that was there before, which Spwn's file now names. An install
// of Spwn's own that was cut short can have left it with no record, so nobody is named as its owner.
export function alreadyThere(plugin: string, { name, version, way }: Exact): string {
    const tool = name.replace(/(?<=.)@[^@/]+$/u, '');
    const give = `To give it to Spwn, run \`${byHand(way, [`${tool}@${version}`])?.repair ?? ''}\`, then apply`;
    return `${plugin}: ${tool} ${version} was already on the machine, and Spwn does not know who installed it, so Spwn uses it, and never updates or removes it. ${give}`;
}

// invariant: a script is said by its number of lines and never by its words, one line alike: it can hold a token. One
// fetched is said by its address, as its record holds it.
function brief(run: string): string {
    if (/^https?:\/\/\S+$/u.test(run)) {
        return run;
    }
    const lines = run.trimEnd().split('\n').length;
    return `a script of ${String(lines)} ${lines === 1 ? 'line' : 'lines'}`;
}

// value: the names of a record as a person reads them: a script is said by its number of lines.
export function shownNames({ names, way }: Pick<Install, 'names' | 'way'>): readonly string[] {
    return way === 'script' ? names.map(brief) : names;
}

const stays: ReadonlySet<Why> = new Set(['seen', 'confirmed', 'unfinished', 'unknown', 'unsure']);

// invariant: what a removal leaves is said the same way. A package one record takes back in this call is never also
// said to be left by another.
export async function saidStays(
    context: Context,
    machine: Machine,
    left: readonly Left[],
    acts: readonly Act[],
): Promise<readonly Notice[]> {
    const gone = new Set(
        acts.flatMap(({ taking }) => taking?.names.map((name) => `${taking.record.way}:${name}`)),
    );
    const notices: Notice[] = [];
    for (const group of grouped(left.filter(({ name, way }) => !gone.has(`${way}:${name}`)))) {
        const [
            { moved, plugin, way, why } = {
                moved: undefined,
                plugin: '',
                way: '',
                why: 'unknown' as const,
            },
        ] = group;
        const names = namesOf(group);
        const by = moved === true ? ` by ${way}` : '';
        const all = `${pluginsOf(group)}: left ${names.join(', ')}${by}, ${reasonOf(why, names.length > 1)}`;
        const purpose = `To remove ${names.length > 1 ? 'them' : 'it'} yourself`;
        const says =
            stays.has(why) && byHand(way, names) !== undefined
                ? `${all}. ${await removing(context, machine, { names, purpose, way })}`
                : all;
        notices.push({ plugin, says });
    }
    return notices;
}

// value: what a plan says of the names a record from before receipts holds, which a removal will leave. The removal
// gives the command, and asks the manager then what else it would take: a plan asks nothing for it.
export function legacy(record: Install | undefined): readonly string[] {
    const names = record === undefined ? [] : unsure(record);
    if (record === undefined || names.length === 0) {
        return [];
    }
    const it = names.length > 1 ? 'them' : 'it';
    const gives =
        byHand(record.way, names) === undefined
            ? ''
            : `. Removing the plugin gives the command to remove ${it} yourself`;
    return [
        `${record.plugin}: leave ${shownNames({ names, way: record.way }).join(', ')} on removal, ${reasonOf('unknown', names.length > 1)}${gives}`,
    ];
}
