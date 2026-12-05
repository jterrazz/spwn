import { pinned } from '@spwn/core/machine/image';
import { idOf } from '@spwn/core/machine/machine';

// value: one key of the engine's lock table, by its name, taken shared or exclusive.
export type Key = { readonly name: string; readonly shared: boolean };

// value: the input of a call, as its line carried it, read for the words its keys are named by.
export type Given = Readonly<Record<string, unknown>>;

// value: the keys a call takes, from its input alone.
export type Hold = (input: Given) => readonly Key[];

// value: the old turn of the engine, every act's until it is narrowed out of it (plan amendment 160,
// JUDGEMENT-2026-12-05 section 1.4).
export const turn = 'turn';

// value: the image store whole: shared by a fetch and a make, exclusive for what prunes it or builds by names no input
// gives.
export const images = 'images';

// value: a guest of the hypervisor, machine or image alike, since both live in its one list of names.
export function guest(name: string): string {
    return `guest:${name}`;
}

const exclusive = (name: string): Key => ({ name, shared: false });
const shared = (name: string): Key => ({ name, shared: true });

const alone: Key = exclusive(turn);

function word(input: Given, field: string): string {
    const value = input[field];
    return typeof value === 'string' ? value : '';
}

// invariant: a fetch of an image this build pins by digest is narrowed out of the turn: it holds its guest's name
// exclusive and the image store shared, and nothing else, so an act on any other guest runs beside it. An update of
// any other image is a build, and a bare update fetches every image held: both keep the turn.
function updated(input: Given): readonly Key[] {
    const image = word(input, 'image');
    if (image === '') {
        return [alone, exclusive(images)];
    }
    const fetch = [exclusive(guest(image)), shared(images)];
    return pinned.includes(image) ? fetch : [alone, ...fetch];
}

// value: the rows of the lock table that take more than the turn: each call that writes a resource a narrowed act
// writes, with the key it takes for it (specs/architecture/locks/resources.txt).
const rows: Readonly<Record<string, Hold>> = {
    'engine.uninstall': () => [alone, exclusive(images)],
    'images.build': () => [alone, exclusive(images)],
    'images.delete': (input) => [alone, exclusive(guest(word(input, 'image'))), shared(images)],
    'images.update': updated,
    'machines.create': (input) => [
        alone,
        exclusive(guest(idOf(word(input, 'name')))),
        shared(guest(word(input, 'image'))),
        shared(images),
    ],
    'memory.reset': () => [alone, exclusive(images)],
};

// value: every other act the program declares, each holding the turn alone, as the oracle's one mutex held it.
export const turned: readonly string[] = [
    'accounts.sign-in',
    'accounts.sign-out',
    'automations.remove',
    'awake.keep',
    'awake.off',
    'devices.forget',
    'devices.pair',
    'engine.beat',
    'engine.open',
    'engine.quit',
    'engine.restart',
    'engine.use',
    'extensions.off',
    'extensions.on',
    'library.copy',
    'library.new',
    'machinefile.apply',
    'machinefile.follow',
    'machinefile.unfollow',
    'machinefile.update',
    'machines.cleanup',
    'machines.cp',
    'machines.delete',
    'machines.edit',
    'machines.exec',
    'machines.restart',
    'machines.ssh',
    'machines.start',
    'machines.stop',
    'machines.wake',
    'needs.clear',
    'needs.fix',
    'plugins.install',
    'plugins.move',
    'plugins.remove',
    'plugins.update',
    'ports.declare',
    'ports.https',
    'ports.share',
    'ports.undeclare',
    'ports.unshare',
    'preferences.edit',
    'servers.disable',
    'servers.enable',
    'settings.set',
    'settings.unset',
    'setup.init',
    'sources.add',
    'sources.remove',
    'sources.update',
    'storage.erase',
    'storage.free',
    'storage.move',
    'vault.add',
    'vault.grant',
    'vault.remove',
    'vault.revoke',
];

// value: the names of the acts the table holds a row of beyond the turn.
export const keyed: readonly string[] = Object.keys(rows).toSorted();

// invariant: an act takes the keys its row names, from its input; an act with no row, a call the table does not know
// among them, takes the turn exclusive, as every act took it before the table (JUDGEMENT-2026-12-05 section 1.4).
export function held(name: string, input: Given): readonly Key[] {
    return rows[name]?.(input) ?? [alone];
}

// invariant: a line whose input is no object of words is read as no words, so its act keeps the turn or names keys of
// empty words, never fewer keys than its row says.
export function given(raw: string): Given {
    try {
        const parsed: unknown = JSON.parse(raw);
        return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
            ? (parsed as Given)
            : {};
    } catch {
        return {};
    }
}

// invariant: the beat of a machine takes its guest shared and the turn shared, never waiting: it is skipped while an
// act holds either or waits for one exclusive (JUDGEMENT-2026-12-05 section 1.4, "The beat").
export function beaten(machine: string): readonly Key[] {
    return [shared(guest(machine)), shared(turn)];
}
