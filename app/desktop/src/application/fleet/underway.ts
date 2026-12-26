import type { Operation } from './model.ts';

// value: the words an act goes by while it runs ("Starting tour-w1"), what it acts on after them.
const DOING: Readonly<Record<string, string>> = {
    'accounts.sign-in': 'Signing in on',
    'accounts.sign-out': 'Signing out on',
    'automations.remove': 'Removing an automation on',
    'awake.keep': 'Keeping awake',
    'awake.off': 'Letting sleep',
    'checks.run': 'Checking',
    'devices.forget': 'Unlinking',
    'devices.link': 'Linking',
    'devices.pair': 'Pairing',
    'devices.reach': 'Reaching',
    'extensions.off': 'Turning off an extension on',
    'extensions.on': 'Turning on an extension for',
    'images.build': 'Building',
    'images.delete': 'Deleting',
    'images.update': 'Fetching',
    'machinefile.apply': 'Applying the Machinefile to',
    'machinefile.follow': 'Following a Machinefile on',
    'machinefile.update': 'Updating the Machinefile of',
    'machines.cleanup': 'Cleaning up',
    'machines.cp': 'Copying files on',
    'machines.create': 'Making',
    'machines.delete': 'Deleting',
    'machines.edit': 'Changing',
    'machines.exec': 'Running a command on',
    'machines.keep': 'Keeping',
    'machines.rebuild': 'Rebuilding',
    'machines.restart': 'Restarting',
    'machines.start': 'Starting',
    'machines.stop': 'Stopping',
    'needs.fix': 'Fixing a need on',
    'plugins.import': 'Importing plugins from',
    'plugins.install': 'Installing plugins on',
    'plugins.move': 'Moving plugins on',
    'plugins.remove': 'Removing plugins on',
    'plugins.update': 'Updating plugins on',
    'servers.enable': 'Turning on the servers of',
    'settings.refresh': 'Reading a setting on',
    'settings.set': 'Changing a setting on',
    'settings.unset': 'Clearing a setting on',
    'storage.erase': 'Erasing files on',
    'storage.free': 'Freeing space on',
    'storage.move': 'Moving storage on',
};

// value: what an act is on while the engine has not named it.
const UNNAMED: Readonly<Record<string, string>> = {
    'images.build': 'images',
    'images.update': 'every image',
    'machines.create': 'a new machine',
};

// value: the word alone, said of nothing: without the preposition that waits for a name.
const alone = (words: string): string => words.replace(/ (?:for|from|of|on|to)$/u, '');

// value: the act as a row says it: its verb, without the thing the machine's own page names, so that no column cuts it.
const brief = (words: string): string =>
    `${alone(words).replace(/(?<! (?:off|on)) (?:a|an|the) .+$/u, '')}…`;

// invariant: an act that runs is said in words from its call and what it is on, never under the name of its call: one
// invariant: no table names, as an extension's, is said as work.
export function underwayOf(name: string, on: string): string {
    const words = DOING[name];
    const target = on === '' ? (UNNAMED[name] ?? '') : on;
    if (words === undefined) {
        return target === '' ? 'Working' : `Working on ${target}`;
    }
    return target === '' ? alone(words) : `${words} ${target}`;
}

// value: the word a row says of its own machine while an act of the window runs on it; the window edits a name alone.
export const rowWordOf = (name: string): string =>
    name === 'machines.edit' ? 'Renaming…' : brief(DOING[name] ?? 'Working');

// value: the word of an act already said in words, in a row that names what it is on beside it.
export function rowSaid(label: string, named: readonly string[]): string {
    const words = label.replace(/…$/u, '');
    const name = named.find((one) => one !== '' && words.endsWith(` ${one}`));
    return brief(name === undefined ? words : words.slice(0, -name.length - 1));
}

// value: an act already said in words, its last word being the id of what it is on, which has no space, said by name.
export const actNamed = (label: string, name: (id: string) => string): string =>
    label.replace(/(?<id>[^\s…]+)(?=…?$)/u, (id) => name(id));

// value: a call at the head of a text the engine wrote, then what it is on.
const CALLED = /^(?<name>[a-z][a-z-]*\.[a-z][a-z-]*)(?: (?:of )?(?<on>.+))?$/u;

// invariant: a label the engine wrote with the name of its call is said in words; any other is said as it came.
export function labelSaid(label: string): string {
    const { name, on = '' } = CALLED.exec(label)?.groups ?? {};
    return name === undefined ? label : underwayOf(name, on);
}

const WAITS = 'wait for ';

// invariant: a step that waits for another act says that act in words.
export function stepSaid(step: string): string {
    const act = step.startsWith(WAITS) ? step.slice(WAITS.length) : '';
    return CALLED.test(act) ? `Waiting for another act: ${labelSaid(act)}` : step;
}

// value: what an act that turns a machine off also ends: a sign-in that waits there at its page.
export const endsWith = (operations: readonly Operation[], id: string): string =>
    operations.some(
        (one) => one.target === id && one.ended === undefined && one.shown !== undefined,
    )
        ? 'The sign-in under way ends with it.'
        : '';
