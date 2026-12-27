// value: one key of the engine's lock table, by its name, taken shared or exclusive.
export type Key = { readonly name: string; readonly shared: boolean };

// value: the old turn of the engine, every act's until it is narrowed out of it.
export const turn = 'turn';

// value: the steps an act runs inside one guest: shared by every act that names its machine, each beside that guest,
// and exclusive for every other act that takes the turn, so none of those runs while such an act lent the turn.
export const steps = 'steps';

// value: the image store whole: shared by a fetch and a make, exclusive for what prunes it or builds by names no input
// gives.
export const images = 'images';

// value: the operations the registry holds and their store `engine.operations`: shared by every act that writes them,
// since the registry alone writes them, one change at a time (specs/architecture/locks/resources.txt).
export const operations = 'operations';

// value: what the window told the engine of the permissions, held by the engine's memory alone and replaced whole by
// value: each tell: the one key of the act that writes it, so a tell never waits for the turn of a long act.
export const heard = 'heard';

// value: the vault, the devices linked, the shared sources and the needs of this Mac, each the one key of the acts that
// change it: such an act lends the turn while a guest or the network answers it, and none of the same kind runs meanwhile.
export const vault = 'vault';
export const devices = 'devices';
export const sources = 'sources';
export const needs = 'needs';

// value: this Mac's device key and the file that wraps it: shared by every act that makes it, since its own store makes
// it once, whoever asks, so a person who asks for the key never waits for the turn of a long act nor for a pairing's word.
export const deviceKey = 'device-key';

// value: a guest of the hypervisor, machine or image alike, since both live in its one list of names.
export function guest(name: string): string {
    return `guest:${name}`;
}

// value: who uses an image: shared by each claim of a machine from it, exclusive for a clean-up; a fetch takes none.
export function used(image: string): string {
    return `used:${image}`;
}

export const exclusive = (name: string): Key => ({ name, shared: false });
export const shared = (name: string): Key => ({ name, shared: true });

// invariant: an act that takes the turn and says nothing of the steps takes them exclusive: it waits for the whole of
// an apply, whatever turn that apply lent meanwhile.
export function whole(keys: readonly Key[]): readonly Key[] {
    const turned = keys.some((key) => key.name === turn && !key.shared);
    return turned && !keys.some((key) => key.name === steps) ? [...keys, exclusive(steps)] : keys;
}
