import type { Anchor, Key, Presence } from '../../../device/composition.ts';

// value: the doors of this Mac the devices are handed: its device key, the sheet that asks its owner to let a device
// in, and the keychain item that keeps the head of the book.
export type Doors = {
    readonly anchor: Anchor;
    readonly key: Key;
    readonly presence: Presence;
};

// invariant: the devices are handed the three doors by name and nothing else of the object that holds them, so no
// wider object replaces the engine's clock, its families or its shelf.
export function doorsOf(doors: Doors | undefined): Partial<Doors> {
    return doors === undefined
        ? {}
        : { anchor: doors.anchor, key: doors.key, presence: doors.presence };
}
