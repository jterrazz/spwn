import {
    found as foundBy,
    held as heldBy,
    trusted as trustedBy,
} from '../../../../internal/infrastructure/local/held.ts';
import type { Ground } from '../../__setup__/disk.ts';

export const found = async (
    ground: Ground,
    state: string,
    home: string,
): ReturnType<typeof foundBy> => await foundBy(ground.kernel, state, home);

export const trusted = async (
    ground: Ground,
    state: string,
    home: string,
): ReturnType<typeof trustedBy> => await trustedBy(ground.kernel, state, home);

export const held = async (ground: Ground, state: string): ReturnType<typeof heldBy> =>
    await heldBy(ground.kernel, ground.door, state);

// value: a home of the test's own, its user's alone, and the folder of the state it names under it.
export async function homed(
    ground: Ground,
): Promise<{ readonly home: string; readonly state: string }> {
    const home = await ground.folder('held-');
    return { home, state: `${home}/.local/state/spwn-next` };
}

export async function modeOf(ground: Ground, path: string): Promise<string | undefined> {
    const mode = await ground.mode(path);
    return mode?.toString(8);
}
