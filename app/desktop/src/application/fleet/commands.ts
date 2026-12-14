import type { Call } from './model.ts';

// value: the command line a confirmation ends with, or why its button is drawn closed.
export type Command = { readonly line: string } | { readonly waits: 'not built yet' };

// value: the acts of UI-SPEC whose call the engine of this tree has today (the contracts of core/, read at
// value: dd73927dc1): every other act is drawn closed on the engine source. The process may still refuse one of these
// value: until lot UI-13 lets the window ask it.
export const ENGINE_ACTS: ReadonlySet<string> = new Set([
    'devices.forget',
    'images.update',
    'machinefile.apply',
    'machinefile.follow',
    'machines.create',
    'machines.delete',
    'machines.restart',
    'machines.start',
    'machines.stop',
    'needs.fix',
    'settings.set',
    'settings.unset',
]);

const many = (value: readonly string[] | string | undefined): readonly string[] =>
    value === undefined ? [] : typeof value === 'string' ? [value] : value;

const one = (call: Call, key: string): string => many(call.inputs[key]).join(',');

// invariant: a value the shell would split or read is quoted, its quotes escaped; a bare word stays bare.
function shell(value: string): string {
    return /^[\w@./:,+-]+$/u.test(value) ? value : quoted(value);
}

// invariant: inside double quotes the shell still reads a quote, a dollar, a backtick and a backslash: each is escaped.
function quoted(value: string): string {
    return `"${value.replaceAll(/["$`\\]/gu, String.raw`\$&`)}"`;
}

const option = (call: Call, key: string, flag = key): string => {
    const value = one(call, key);
    return value === '' ? '' : ` --${flag} ${shell(value)}`;
};

const level = (call: Call): string =>
    ` --for ${one(call, 'for')}${one(call, 'with') === 'machines' ? ' --with-machines' : ''}`;

// value: each act's words, as UI-SPEC's confirmations print them (demo v9, src/js/main.js `A`); the grammar of the
// value: target command line (cli-target G2, `spwn machines stop`) differs, an open question this table alone answers.
const WORDS: Readonly<Record<string, (call: Call) => string>> = {
    'accounts.sign-in': (call) =>
        `accounts sign-in ${one(call, 'account')} --on ${one(call, 'on')}`,
    'checks.run': (call) => `check ${one(call, 'machine')}${option(call, 'only')}`,
    'devices.forget': (call) => `devices unlink ${one(call, 'device')}`,
    'devices.link': (call) => `devices link ${one(call, 'code')}`,
    'devices.reach': (call) => `devices reach ${one(call, 'device')}`,
    'images.update': (call) => `images update ${one(call, 'image')}`,
    'machinefile.apply': (call) => {
        const machines = many(call.inputs.machines);
        const file = one(call, 'machinefile');
        const target = file === '' ? '' : ` --machinefile ${file}`;
        return `apply${machines.length > 0 ? ` ${machines.join(' ')}` : ''}${target}${option(call, 'only')}${option(call, 'keep')}${option(call, 'remove')}`;
    },
    'machinefile.follow': (call) =>
        `machinefile set ${one(call, 'machine')} ${one(call, 'machinefile')}`,
    'machines.backup': (call) => `backup ${one(call, 'name')}`,
    'machines.create': (call) =>
        `spawn ${one(call, 'machinefile')}${option(call, 'name')}${option(call, 'on')}${Number(one(call, 'count')) > 1 ? ` --count ${one(call, 'count')}` : ''}`,
    'machines.delete': (call) => `delete ${one(call, 'name')}`,
    'machines.keep': (call) => `keep ${one(call, 'name')}`,
    'machines.rebuild': (call) => `rebuild ${one(call, 'name')}`,
    'machines.restart': (call) => `restart ${one(call, 'name')}`,
    'machines.start': (call) => `start ${one(call, 'name')}`,
    'machines.stop': (call) => `stop ${many(call.inputs.names).join(' ')}`,
    'rules.disable': (call) => `rules disable ${one(call, 'rule')}`,
    'rules.enable': (call) => `rules enable ${one(call, 'rule')}`,
    'settings.set': (call) =>
        `set ${one(call, 'name')} ${one(call, 'bare') === 'yes' ? one(call, 'value') : quoted(one(call, 'value'))}${level(call)}`,
    'settings.unset': (call) => `unset ${one(call, 'name')} --for ${one(call, 'for')}`,
    'storage.free': (call) =>
        `storage free ${one(call, 'device')}${option(call, 'image')}${one(call, 'leftovers') === 'yes' ? ' --leftovers' : ''}`,
    'upkeep.set': (call) => `upkeep --at ${one(call, 'at')}`,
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

// invariant: the line of an act is formed here alone, from its call; a call the source does not carry has no line,
// and its button is drawn closed.
export function commandOf(call: Call, built: (name: string) => boolean): Command {
    if (!built(call.name)) {
        return { waits: 'not built yet' };
    }
    const words = WORDS[call.name];
    return { line: `spwn ${words === undefined ? grammar(call) : words(call)}` };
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

export function verbOf(call: Call): string | undefined {
    return VERBS[call.name];
}

// value: the word the live line says when an act ends ("Stopped development-linux in 2 s").
export const PAST: Readonly<Record<string, string>> = {
    'accounts.sign-in': 'Signed in',
    'checks.run': 'Checked',
    'devices.forget': 'Unlinked',
    'devices.reach': 'Still no answer from',
    'images.update': 'Updated the system image on',
    'machinefile.apply': 'Applied its Machinefile to',
    'machinefile.follow': 'Applied a new Machinefile to',
    'machines.backup': 'Backed up',
    'machines.create': 'Spawned',
    'machines.delete': 'Deleted',
    'machines.rebuild': 'Rebuilt',
    'machines.restart': 'Restarted',
    'machines.start': 'Started',
    'machines.stop': 'Stopped',
    'storage.free': 'Freed space on',
};
