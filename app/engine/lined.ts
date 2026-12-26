import type { Meta } from '@spwn/core/kernel/call/call';

const session = "the session is its person's own, and nobody reads what is typed in it";

// value: the acts that leave no line, each with its reason: none is what a person did and would look for later.
export const excused: Readonly<Record<string, string>> = {
    'devices.key': 'it prints a key, which it only makes the first time',
    'engine.beat': 'the engine asks it by its clock, and each job it does writes its own line',
    'engine.open': 'it answers before there is an engine to write',
    'engine.use': 'it changes what one terminal says',
    'machines.exec': session,
    'machines.ssh': session,
    'machines.wake': 'it is not available yet',
    'needs.clear': 'it changes only what the list shows',
    'permissions.tell': 'the window tells what it read',
    'plugins.allow': 'it opens a page of System Settings, where the person acts',
    'plugins.import': 'it reads a machine and changes nothing on it',
    'preferences.edit': 'it opens a file in an editor',
    'settings.refresh': 'it reads again, and ends what a choice already on its line began',
};

// invariant: every act leaves a line of the journal once it has ended but for the excused ones, so a new act has one
// with nothing to remember. A start is a line as a stop is, whoever asks it; one that keeping a machine running makes is
// written by what keeps it so, and one inside a restart is the line of the restart.
export function lined(meta: Meta): boolean {
    return meta.confirms || ((meta.acts || meta.plans) && excused[meta.name] === undefined);
}
