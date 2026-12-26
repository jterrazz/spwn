import type { Device } from '../../../../application/fleet/model.ts';
import { servedOf, UNSERVED } from '../../../../application/fleet/read.ts';
import { placed } from '../../../../application/fleet/viewed.ts';
import type { View } from '../../../../application/fleet/viewed.ts';

// value: a name as the engine keeps it: composed, with no space around it and one between its words.
const kept = (name: string): string =>
    name
        .normalize('NFC')
        .trim()
        .replaceAll(/\p{Zs}+/gu, ' ');

// value: a name as the engine tells two apart, their case aside.
export const fold = (name: string): string => kept(name).toLowerCase().normalize('NFC');

export const isWritten = (name: string): boolean =>
    name.trim() !== '' &&
    Array.from(name.normalize('NFC')).length <= 64 &&
    !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(name);

export const takenSaid = (name: string): string => `${name} is taken. Choose a different name.`;

// value: a name as the engine would make an id of it, its words alone.
const slugOf = (name: string): string =>
    name
        .normalize('NFKD')
        .replaceAll(/\p{M}/gu, '')
        .toLowerCase()
        .replaceAll(/[^a-z0-9]+/gu, '-')
        .replaceAll(/^-|-$/gu, '');

// invariant: the computer itself has its own words, and the name its first run gave it: no machine takes either.
const isComputer = (device: Device | undefined, name: string): boolean =>
    ['this-mac', 'thismac'].includes(slugOf(name)) ||
    (device !== undefined && fold(device.name) === fold(name));

// invariant: a machine of this Mac is gone only once its machines were read without it.
export const goneIn = (view: View, id: string): boolean =>
    view.devices.some((one) => one.local && servedOf(one.machines) !== undefined) &&
    placed(view, id).machine === undefined;

// value: a name typed for a machine: what is asked, none while there is nothing to ask, and why it is refused.
export type Renamed = { readonly name?: string; readonly refused?: string };

// invariant: only what the fleet read already says is said before the press: a name no machine can have, or one another
// invariant: machine of this Mac or the Mac itself holds. The engine judges the rest.
export function renamedOf(view: View, id: string, typed: string): Renamed {
    const name = kept(typed);
    const { device, machine } = placed(view, id);
    if (name === '' || name === machine?.name) {
        return {};
    }
    if (!isWritten(name)) {
        return { refused: 'Use 1 to 64 visible characters.' };
    }
    if (isComputer(device, name)) {
        return { refused: 'This Mac has that name. Choose a different name.' };
    }
    const others = (servedOf(device?.machines ?? UNSERVED) ?? []).filter((one) => one.id !== id);
    return others.some((one) => one.id === fold(name) || fold(one.name) === fold(name))
        ? { refused: takenSaid(name) }
        : { name };
}
