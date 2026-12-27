import { program } from '@spwn/core/extension/display';

import type { Call } from './model.ts';
import { DOTS, secretOf } from './veiled.ts';

// value: the command line a confirmation ends with, or why its button is drawn closed.
export const unavailable = 'Not available yet.';
// value: `veiled` is the line as it is drawn when it holds a value nobody should read; `line` stays the one to run.
export type Command =
    | { readonly line: string; readonly veiled?: string }
    | { readonly waits: typeof unavailable };

// value: whether a source carries a call: by its name, and by the form its inputs give it, since a source may carry
// value: an act for one machine and not for a level above it.
export type Built = (name: string, call: Call) => boolean;

// value: the acts the window forms that the engine of this tree has a call for AND the process of the desktop
// value: lets through (native/src/next.rs, acts.generated.rs), in a form the call's contract carries; every other act
// value: is drawn closed on the engine source. `needs.fix` is the call a need read on this Mac is met by.
export const ENGINE_ACTS: ReadonlySet<string> = new Set([
    'accounts.sign-in',
    'accounts.sign-out',
    'automations.remove',
    'awake.keep',
    'awake.off',
    'checks.run',
    'devices.forget',
    'devices.link',
    'devices.reach',
    'extensions.off',
    'extensions.on',
    'extensions.unset',
    'images.delete',
    'images.update',
    'machinefile.apply',
    'machinefile.follow',
    'machines.create',
    'machines.delete',
    'machines.edit',
    'machines.keep',
    'machines.restart',
    'machines.start',
    'machines.stop',
    'needs.fix',
    'operations.cancel',
    'plugins.update',
    'ports.unshare',
    'rules.choose',
    'rules.disable',
    'rules.enable',
    'servers.disable',
    'servers.enable',
    'settings.refresh',
    'settings.set',
    'settings.unset',
    'storage.free',
    'storage.move',
    'upkeep.set',
]);

// value: the acts whose plan the engine says before the question of the window.
export const PLANNED: ReadonlySet<string> = new Set([
    'accounts.sign-out',
    'automations.remove',
    'devices.forget',
    'devices.link',
    'extensions.off',
    'extensions.on',
    'extensions.unset',
    'plugins.update',
    'ports.unshare',
    'servers.enable',
    'storage.free',
    'storage.move',
]);

const many = (value: readonly string[] | string | undefined): readonly string[] =>
    value === undefined ? [] : typeof value === 'string' ? [value] : value;

const one = (call: Call, key: string): string => many(call.inputs[key]).join(',');

// invariant: a value the shell would split or read is quoted, its quotes escaped; a bare word stays bare.
export function shell(value: string): string {
    return /^[\w@./:,+…-]+$/u.test(value) ? value : quoted(value);
}

// invariant: inside double quotes the shell still reads a quote, a dollar, a backtick and a backslash: each is escaped.
function quoted(value: string): string {
    return `"${value.replaceAll(/["$`\\]/gu, String.raw`\$&`)}"`;
}

const option = (call: Call, key: string, flag = key): string => {
    const value = one(call, key);
    return value === '' ? '' : ` --${flag} ${shell(value)}`;
};

// value: where a setting is set: on one machine, on a device and its machines, or on every machine.
const place = (call: Call): string =>
    call.level?.kind === 'machine'
        ? ` --on ${shell(call.level.machine)}`
        : call.level?.kind === 'shared'
          ? ' --on "This Mac" --with-machines'
          : call.level?.kind === 'all' || one(call, 'for') === 'all'
            ? ' --all'
            : ` --on ${shell(one(call, 'for'))}${one(call, 'with') === 'machines' ? ' --with-machines' : ''}`;

// value: one line per target, each a whole command, joined as a shell runs them in turn.
const each = (lines: readonly string[]): string => lines.join(` && ${program} `);

function applying(call: Call): string {
    const file = one(call, 'machinefile');
    const words = `machinefile apply${file === '' ? '' : ` ${file}`}`;
    const picks = `${option(call, 'only')}${option(call, 'keep')}${one(call, 'remove') === 'true' ? ' --remove' : option(call, 'remove')}`;
    const machines = many(call.inputs.machines);
    return machines.length === 0
        ? `${words}${picks}`
        : each(
              machines.map((machine, index) => {
                  const seen = many(call.inputs.seen)[index];
                  const approval =
                      one(call, 'remove') === 'true' ? `--confirm ${shell(machine)}` : '--yes';
                  return `${words} --on ${shell(machine)}${picks}${seen === undefined ? '' : ` --seen ${shell(seen)} ${approval}`}`;
              }),
          );
}

function creating(call: Call): string {
    const from =
        call.inputs.image !== undefined || call.inputs.from !== undefined
            ? `${option(call, 'image')}${option(call, 'from')}`
            : `${option(call, 'machinefile', 'from')}${option(call, 'on')}`;
    const sizes = ['cpus', 'memory', 'disk'].map((key) => option(call, key)).join('');
    const names = many(call.inputs.names ?? call.inputs.name);
    return names.length === 0
        ? `machines create${from}`
        : each(names.map((name) => `machines create ${shell(name)}${from}${sizes}`));
}

// value: the line an owner runs for an act the window does not carry: `{place}` stands where the command takes it.
export const lineAt = (words: string, spot: string): string =>
    `${program} ${words.replaceAll('{place}', () => shell(spot))}`;

export function followWords(file: string, machine: string): string {
    return `machinefile follow ${shell(file)} --on ${shell(machine)}`;
}

const turning = (call: Call, word: string): string =>
    `extensions ${word} ${shell(one(call, 'extension'))}${option(call, 'on', 'machine')}`;

// value: each act's words, as the command line writes them (noun, then verb;
// value: what it acts on is a positional, where it runs is `--on`). An act the engine has no call for keeps the words
// value: its confirmation prints, and it is drawn closed on the engine source.
const WORDS: Readonly<Record<string, (call: Call) => string>> = {
    'accounts.sign-in': (call) =>
        `accounts sign-in ${one(call, 'account')} --on ${shell(one(call, 'on'))}`,
    'accounts.sign-out': (call) =>
        `accounts sign-out ${shell(one(call, 'account'))}${option(call, 'on')} --yes`,
    'automations.remove': (call) =>
        `automations remove ${shell(one(call, 'label'))}${option(call, 'on')}${option(call, 'label', 'confirm')}`,
    'awake.keep': (call) =>
        `awake keep ${one(call, 'for').split(' ').map(shell).join(' ')} --on ${shell(one(call, 'device'))}`,
    'awake.off': (call) => `awake off --on ${shell(one(call, 'device'))}`,
    'checks.run': (call) => `checks run --on ${shell(one(call, 'machine'))}${option(call, 'only')}`,
    'devices.forget': (call) =>
        `devices forget ${shell(one(call, 'device'))} --confirm ${shell(one(call, 'device'))}`,
    'devices.link': (call) => `devices link ${shell(one(call, 'name'))}`,
    'devices.reach': (call) => `devices reach ${shell(one(call, 'device'))}`,
    'extensions.off': (call) => turning(call, 'off'),
    'extensions.on': (call) => turning(call, 'on'),
    'extensions.unset': (call) => turning(call, 'unset'),
    'images.delete': (call) => `images delete ${shell(one(call, 'image'))}`,
    'images.update': (call) => `images update ${one(call, 'image')}`,
    'machinefile.apply': applying,
    'machinefile.follow': (call) => followWords(one(call, 'machinefile'), one(call, 'machine')),
    'machines.create': creating,
    'machines.delete': (call) => `machines delete ${shell(one(call, 'name'))}`,
    'machines.edit': (call) => `machines edit ${one(call, 'machine')}${option(call, 'name')}`,
    'machines.keep': (call) => `machines keep ${one(call, 'machine')}`,
    'machines.restart': (call) => `machines restart ${one(call, 'name')}`,
    'machines.start': (call) => `machines start ${one(call, 'name')}`,
    'machines.stop': (call) => each(many(call.inputs.names).map((name) => `machines stop ${name}`)),
    'operations.cancel': (call) => `operations cancel ${one(call, 'id')}`,
    'plugins.update': (call) =>
        `plugins update ${shell(one(call, 'plugin'))}${option(call, 'on')}${option(call, 'plugin', 'confirm')}`,
    'ports.unshare': (call) => `ports unshare ${shell(one(call, 'port'))}${option(call, 'on')}`,
    'rules.choose': (call) =>
        `rules choose ${shell(one(call, 'rule'))}${option(call, 'machine')}${option(call, 'choice')} --yes`,
    'rules.disable': (call) => `rules disable ${shell(one(call, 'rule'))} --yes`,
    'rules.enable': (call) =>
        `rules enable ${shell(one(call, 'rule'))}${call.ruleNeedsYes ? ' --yes' : ''}`,
    'servers.disable': (call) => `servers disable${option(call, 'machine', 'on')} --by-file --yes`,
    'servers.enable': (call) =>
        `servers enable --on ${shell(one(call, 'machine'))} --confirm ${shell(one(call, 'machine'))}`,
    'settings.set': (call) =>
        `settings set ${shell(one(call, 'name'))} ${one(call, 'bare') === 'yes' ? shell(one(call, 'value')) : quoted(one(call, 'value'))}${place(call)}`,
    'settings.refresh': (call) =>
        `settings refresh ${shell(one(call, 'name'))} --on ${shell(one(call, 'machine'))}`,
    'settings.unset': (call) =>
        `settings unset ${shell(one(call, 'name'))}${place(call)}${option(call, 'seen')} --yes`,
    'storage.free': (call) =>
        `storage free --on ${shell(one(call, 'device'))}${option(call, 'folder')}${one(call, 'image') === '' && one(call, 'leftovers') === '' ? ' --yes' : ''}`,
    'storage.move': (call) =>
        `storage move ${shell(one(call, 'plugin'))}${option(call, 'on')}${option(call, 'plugin', 'confirm')}`,
    'upkeep.set': (call) => `upkeep set --at ${one(call, 'at')}`,
};

// value: a call no table names, printed as the grammar of the command line says (noun, verb, then each input by
// value: its name, sorted), so a call the engine names is still shown as a line.
function grammar(call: Call): string {
    const inputs = Object.keys(call.inputs)
        .toSorted()
        .map((key) => ` --${key} ${shell(one(call, key))}`)
        .join('');
    return `${call.name.split('.').join(' ')}${inputs}`;
}

// value: the id of the need a call meets, when a need read on this Mac carries it (`needs.fix` asks by it).
export const needOf = (call: Call): string => one(call, 'need');

// invariant: the line of an act is formed here alone, from its call; a call the source does not carry, or not in the
// form its inputs give it, has no line, and its button is drawn closed. A call that meets a need read on this Mac is
// the line that fixes that need.
export function commandOf(call: Call, built: Built): Command {
    if (call.name === 'machines.rebuild' || !built(call.name, call)) {
        return { waits: unavailable };
    }
    if (needOf(call) !== '') {
        return { line: `${program} needs fix ${needOf(call)}` };
    }
    const words = WORDS[call.name] ?? grammar;
    const hides =
        call.name === 'settings.set' && 'secret' in secretOf(one(call, 'name'), one(call, 'value'));
    return {
        line: `${program} ${words(call)}`,
        ...(hides
            ? {
                  veiled: `${program} ${words({ ...call, inputs: { ...call.inputs, value: DOTS } })}`,
              }
            : {}),
    };
}

// value: the words that read what an extension exposes on a place, as the command line writes them: the keep-awake and the vault are this device's and name no place.
const READS: Readonly<Record<string, (spot: string) => string>> = {
    accounts: (spot) => `accounts list --on ${spot}`,
    awake: () => 'awake show',
    network: (spot) => `ports list --on ${spot}`,
    passwords: () => 'vault list',
    servers: (spot) => `servers list --on ${spot}`,
    storage: (spot) => `storage show --on ${spot}`,
};

// value: the extensions the target command line gives no noun to read.
const UNREAD: ReadonlySet<string> = new Set(['usage', 'virtualization']);

// invariant: the read line an empty state prints is formed here alone, from the extension and the place; an
// invariant: extension the command line has no noun for prints none, and any other is read as the setting it is.
export function readOf(extension: string, spot: string): string | undefined {
    if (UNREAD.has(extension)) {
        return undefined;
    }
    const words = READS[extension];
    const on = shell(spot);
    return `${program} ${words === undefined ? `settings show ${shell(extension)} --on ${on}` : words(on)}`;
}

// value: the verb a need's row shows for the call that meets it.
const VERBS: Readonly<Record<string, string>> = {
    'accounts.sign-in': 'Sign in…',
    'images.update': 'Update…',
    'machinefile.apply': 'Apply…',
    'machines.keep': 'Keep it…',
    'machines.restart': 'Restart…',
    'machines.start': 'Start…',
    'storage.free': 'Free space…',
};

export const verbOf = (call: Call): string | undefined => VERBS[call.name];

// value: the word the live line says when an act ends ("Stopped domekitchen-linux in 2 s").
// value: a setting act has no word here: its line names the setting and its place, a whole sentence its asking carries.
export const PAST: Readonly<Record<string, string>> = {
    'accounts.sign-in': 'Signed in',
    'checks.run': 'Checked',
    'devices.forget': 'Unlinked',
    'devices.link': 'Linked',
    'devices.reach': 'Reached',
    'images.delete': 'Deleted',
    'images.update': 'Updated the system image',
    'machinefile.apply': 'Applied its Machinefile to',
    'machinefile.follow': 'Now following the Machinefile on',
    'machines.create': 'Spawned',
    'machines.delete': 'Deleted',
    'machines.keep': 'Kept',
    'machines.restart': 'Restarted',
    'machines.start': 'Started',
    'machines.stop': 'Stopped',
    'operations.cancel': 'Cancelled',
    'storage.free': 'Freed space on',
};
