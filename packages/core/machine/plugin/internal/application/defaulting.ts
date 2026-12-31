import { createHash } from 'node:crypto';

import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Default, Manifest, Restart } from '../../../../plugin/manifest.ts';
import { restarts } from '../../../../plugin/restart.ts';
import { stepFailed } from '../../contract/modes.ts';
import { isSaid, plain, says } from '../domain/agented.ts';
import type { Given, Owner } from '../domain/agented.ts';
import { defaultAt, reading, record, unwritesDefault, writesDefault } from '../domain/defaulted.ts';
import type { Held } from '../domain/defaulted.ts';
import type { Mark } from '../domain/filed.ts';
import { markAt } from './marking.ts';

function sha(text: string): string {
    return createHash('sha256').update(text).digest('hex');
}

// value: the keys plugins earlier in the plan write, by the path their mark names them by, each to the plugin that
// writes it.
type Claimed = Map<string, string>;

// value: what one read of the defaults answered: whether the machine has `defaults` at all, and each key asked, by its
// domain then its key, with the kind it holds and the text `defaults read` printed of it; and, as the plan is made
// plugin by plugin from that one read, the keys the plugins before write (`claimed`).
export type Defaults = {
    readonly absent: boolean;
    readonly at: ReadonlyMap<string, { readonly held: Held; readonly text: string }>;
    readonly claimed: Claimed;
};

const helds: readonly Held[] = ['bool', 'float', 'int', 'none', 'other', 'string'];

// value: every key a plan of these plugins reads: each default a plugin gives, and each a mark of Spwn's names.
export function defaultKeys(
    plugins: readonly { readonly manifest: Pick<Manifest, 'defaults'> }[],
    found: readonly Mark[],
): readonly string[] {
    const keys = new Set<string>();
    for (const one of plugins.flatMap((plugin) => plugin.manifest.defaults ?? [])) {
        keys.add(defaultAt(one));
    }
    for (const mark of found.filter((one) => one.kind === 'default')) {
        keys.add(mark.rel);
    }
    return [...keys].toSorted();
}

// invariant: the defaults are read once per plan, and only when a plugin of the plan gives one or a mark names one;
// what they hold stays in the engine: no step and no sentence carries a value of the owner's.
export async function defaultsOf(
    context: Context,
    machine: Pick<Machine, 'name' | 'run'>,
    keys: readonly string[],
): Promise<Defaults> {
    if (keys.length === 0) {
        return { absent: false, at: new Map(), claimed: new Map() };
    }
    const words = keys.flatMap((key) => {
        const cut = key.indexOf('/');
        return [key.slice(0, cut), key.slice(cut + 1)];
    });
    const ran = await machine.run(context, '/bin/sh', '-c', reading, 'sh', ...words);
    if (ran.exit !== 0) {
        throw stepFailed.of(
            `the defaults of ${machine.name()} could not be read (exit ${String(ran.exit)})`,
        );
    }
    const at = new Map<string, { readonly held: Held; readonly text: string }>();
    let absent = false;
    for (const part of ran.output.split(record).slice(1)) {
        const line = part.indexOf('\n');
        const head = line === -1 ? part : part.slice(0, line);
        const [key = '', said = ''] = head.split(' ');
        if (key === '-' && said === 'absent') {
            absent = true;
            continue;
        }
        const held = helds.find((one) => one === said) ?? 'other';
        at.set(key, { held, text: line === -1 ? '' : part.slice(line + 1) });
    }
    return { absent, at, claimed: new Map() };
}

// invariant: a value read back is the plugin's when it is of its kind and says its value as `defaults read` prints
// it: `1` or `0` for a bool, the same number for an int or a float, the very line for a string.
function fits(given: Default, held: Held, text: string): boolean {
    if (held !== given.type) {
        return false;
    }
    const read = text.endsWith('\n') ? text.slice(0, -1) : text;
    switch (given.type) {
        case 'bool': {
            return read === (given.value === 'true' ? '1' : '0');
        }
        case 'string': {
            return read === given.value;
        }
        default: {
            return read.trim() !== '' && Number(read) === Number(given.value);
        }
    }
}

// value: the step that restarts a process once a default is written or given back, which runs only on a word.
function restarted(named: Restart): Given {
    return { daytime: `it restarts ${named}`, step: restarts(named) };
}

// value: the processes the restart a mark of a default records names, as its second line says it.
const recorded: readonly Restart[] = ['ControlCenter', 'Dock', 'Finder', 'SystemUIServer'];

// value: the process a mark of a default says its default restarts, none when it says `restarts -` or nothing.
function restartIn(mark: Mark): Restart | undefined {
    const [line = ''] = (mark.more ?? '').split('\n');
    return recorded.find((one) => line === `restarts ${one}`);
}

// value: whose a key is: its mark's plugin, else the one before in the plan that writes it, else the one asking.
function holderOf(rel: string, mark: Mark | undefined, seen: Defaults, plugin: string): string {
    return mark?.plugin ?? seen.claimed.get(rel) ?? plugin;
}

// value: the steps of one default of a plugin, read against what the key holds and the mark Spwn keeps for it.
function oneDefault(
    owner: Owner,
    given: Default,
    seen: Defaults,
    found: readonly Mark[],
): readonly Given[] {
    const { plugin } = owner;
    const rel = defaultAt(given);
    const read = seen.at.get(rel) ?? { held: 'none', text: '' };
    const mark = found.find((one) => one.kind === 'default' && one.rel === rel);
    const named = `the default ${given.domain} ${given.key}`;
    const holder = holderOf(rel, mark, seen, plugin);
    if (read.held === 'other') {
        return [
            plain(
                says(
                    plugin,
                    `${named} holds a kind no plugin writes, an array, a dictionary, a date or bytes: it is the owner's, and left`,
                ),
            ),
        ];
    }
    if (holder !== plugin) {
        return [
            plain(
                says(
                    plugin,
                    `${named} is written by ${holder}: one key has one value, and it is left`,
                ),
            ),
        ];
    }
    seen.claimed.set(rel, plugin);
    const current = read.held === 'none' ? '' : sha(read.text);
    if (mark !== undefined && current !== mark.holds) {
        return [
            plain(
                says(
                    plugin,
                    `${named} was set since Spwn wrote it: it is the owner's now, and left`,
                ),
            ),
        ];
    }
    const now = fits(given, read.held, read.text);
    if (now && (mark === undefined || mark.sum === owner.sum)) {
        return [];
    }
    const step = writesDefault(owner, given, {
        mark: markAt('default', '', rel),
        over: mark !== undefined,
        was: `${read.held}:${current}`,
    });
    const written: Given =
        mark === undefined ? { step } : { changed: `${given.type} ${given.value}`, step };
    return [written];
}

// invariant: the defaults of a plugin are written in the user's own domains, each value the plugin's, on a Mac alone.
// A key is written where it holds nothing of the four kinds' that is not the plugin's value; one that holds an array, a
// dictionary, a date or bytes is the owner's, and left. Its mark keeps the value it held before. A key Spwn wrote is
// written again only when the plugin's value or its sum changed, and only while it still holds what Spwn wrote: one he
// set since is his, and left. A key another plugin's mark names is that plugin's, and so is a key a plugin earlier in
// the plan writes (`claimed`): the later plugin is told, and writes nothing. A default Spwn wrote that the plugin no
// longer gives is given back the value it held before. Each restart a write asks follows it, a step of the plan shown
// and run on a word alone; a machine with no `defaults` is no Mac, and the plan says so.
export function defaultSteps(
    owner: Owner,
    manifest: Pick<Manifest, 'defaults'>,
    seen: Defaults,
    found: readonly Mark[],
): readonly Given[] {
    const { plugin } = owner;
    const listed = manifest.defaults ?? [];
    const mine = found.filter((one) => one.kind === 'default' && one.plugin === plugin);
    if (listed.length === 0 && mine.length === 0) {
        return [];
    }
    if (seen.absent) {
        return listed.length === 0
            ? []
            : [
                  plain(
                      says(
                          plugin,
                          'the machine has no `defaults`, being no Mac: its defaults are not written',
                      ),
                  ),
              ];
    }
    const steps: Given[] = [];
    const restarting = new Set<Restart>();
    for (const given of listed) {
        const written = oneDefault(owner, given, seen, found);
        if (given.restarts !== undefined && written.some((one) => !isSaid(one.step))) {
            restarting.add(given.restarts);
        }
        steps.push(...written);
    }
    const kept = new Set(listed.map(defaultAt));
    const gone = mine.filter((one) => !kept.has(one.rel));
    for (const step of givenBack(plugin, gone)) {
        steps.push({ changed: owner.sum, step });
    }
    for (const named of gone.map(restartIn)) {
        if (named !== undefined) {
            restarting.add(named);
        }
    }
    return [...steps, ...[...restarting].map(restarted)];
}

// value: the steps that give back each default the marks given say Spwn wrote.
function givenBack(plugin: string, marks: readonly Mark[]): readonly Step[] {
    return marks
        .filter((one) => one.kind === 'default' && one.plugin === plugin)
        .map((one) => {
            const cut = one.rel.indexOf('/');
            return unwritesDefault(plugin, {
                domain: one.rel.slice(0, cut),
                key: one.rel.slice(cut + 1),
                mark: markAt('default', '', one.rel),
            });
        });
}

// invariant: a plugin taken back gives back each default the marks say Spwn wrote for it, then restarts, once each, the
// processes those marks record, as the write restarted them: a step run on a word alone, read from the mark so that a
// plugin the Library no longer gives restarts them too.
export function defaultTakings(plugin: string, marks: readonly Mark[]): readonly Given[] {
    const mine = marks.filter((one) => one.kind === 'default' && one.plugin === plugin);
    const restarting = new Set<Restart>();
    for (const named of mine.map(restartIn)) {
        if (named !== undefined) {
            restarting.add(named);
        }
    }
    return [
        ...givenBack(plugin, mine).map((step) => ({ step })),
        ...[...restarting].map(restarted),
    ];
}
