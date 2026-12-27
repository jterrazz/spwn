// value: the words of a call, as its line carried them.
type Words = Readonly<Record<string, unknown>>;

// value: the machines an act's line names, none when it names none or reaches past those it names.
export type Naming = (words: Words) => readonly string[];

const fieldOf =
    (field: string): Naming =>
    (words) => {
        const value = words[field];
        return typeof value === 'string' && value !== '' ? [value] : [];
    };

const machine = fieldOf('machine');

// invariant: a choice made for every machine, or for a Mac and its machines, names no single one, whatever else it says.
const chosen: Naming = (words) => {
    const several = ['all', 'with-machines'].some(
        (field) => ![undefined, null, '', 'false', false].some((off) => off === words[field]),
    );
    return several ? [] : machine(words);
};

// invariant: an end of a copy is a machine's when it holds a colon and no slash before it, as the copy reads it.
const ends: Naming = (words) =>
    ['source', 'destination']
        .flatMap((field) => fieldOf(field)(words))
        .flatMap((end) => /^(?<machine>[^/:]+):/u.exec(end)?.groups?.machine ?? []);

// value: every act that changes the machines it names and nothing another machine's act reads, by the words that name
// them: each holds those machines, and waits for no act of another.
export const naming: Readonly<Record<string, Naming>> = {
    'accounts.sign-in': machine,
    'accounts.sign-out': machine,
    'automations.remove': machine,
    'awake.keep': machine,
    'awake.off': machine,
    'engine.beat': machine,
    'extensions.off': chosen,
    'extensions.on': chosen,
    'extensions.unset': chosen,
    'machinefile.apply': machine,
    'machinefile.follow': machine,
    'machinefile.unfollow': machine,
    'machinefile.update': machine,
    'machines.cleanup': machine,
    'machines.cp': ends,
    'machines.delete': fieldOf('name'),
    'machines.edit': machine,
    'machines.exec': machine,
    'machines.keep': machine,
    'machines.restart': machine,
    'machines.ssh': machine,
    'machines.start': fieldOf('name'),
    'machines.stop': machine,
    'plugins.allow': machine,
    'plugins.import': machine,
    'plugins.install': machine,
    'plugins.move': machine,
    'plugins.remove': machine,
    'plugins.update': machine,
    'ports.declare': machine,
    'ports.https': machine,
    'ports.share': machine,
    'ports.undeclare': machine,
    'ports.unshare': machine,
    'rules.choose': machine,
    'servers.disable': machine,
    'servers.enable': machine,
    'settings.refresh': machine,
    'settings.set': chosen,
    'settings.unset': chosen,
    'storage.erase': machine,
    'storage.free': machine,
    'storage.move': machine,
    'vault.grant': fieldOf('to'),
    'vault.revoke': fieldOf('from'),
};

// value: whether the words of a choice made for several machines name no single one, so its line names none either.
export const ofSeveral = (name: string, words: Words): boolean =>
    naming[name] === chosen && chosen(words).length === 0;

// value: every act that names a machine and is held otherwise than by it and the steps, the whole turn but for the first,
// with the reason a reader is given for it.
export const wholeTurn: Readonly<Record<string, string>> = {
    'accounts.sign-in':
        'it waits minutes for a person at a page, so it holds the sign-in of its machine alone, which no other act takes',
    'machines.rebuild': 'it is not available yet: its keys are chosen with what it will do',
};

// value: the ids an act's keys are named by, where `spelled` read them, and the words of its line where nothing did.
export function namedIn(name: string, words: Words): readonly string[] {
    const { named } = words;
    return Array.isArray(named) ? named.map(String) : (naming[name]?.(words) ?? []);
}
