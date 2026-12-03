import type { Context } from '../../kernel/confirmation/context.ts';
import { held } from '../../kernel/failure/failure.ts';
import type { Hypervisor as Contract } from './contract/hypervisor.ts';
import { tartMissing } from './contract/modes.ts';
import type { Technology } from './internal/application/gateway/technology.ts';
import { Hypervisor } from './internal/application/hypervisor.ts';
import { own } from './internal/infrastructure/tart/own.ts';
import type { Given } from './internal/infrastructure/tart/own.ts';
import { install, pinned, swept } from './internal/infrastructure/tart/place.ts';
import type { Release } from './internal/infrastructure/tart/place.ts';

export type { Given } from './internal/infrastructure/tart/own.ts';

export function over(technology: Technology): Contract {
    return new Hypervisor(technology);
}

// value: the guests of the engine, run through the door runner by the engine's own `tart`, kept in its own folder of
// data, read through the door of installs before it is composed and again before each run, never found by its name on
// a PATH, and kept in the folder of machines of that same folder of data, which files opens.
//
// invariant: a folder a placing was killed in is swept first; then where nothing stands at the place of its own `tart`,
// the engine places the release this build pins, then reads it as it reads one it finds; anything else at that place is
// refused and never replaced. The release is the one this build pins unless a proof hands another.
export async function tart(
    context: Context,
    given: Given,
    release: Release = pinned,
): Promise<Contract> {
    await swept(context, given.files);
    try {
        return over(await own(context, given));
    } catch (error) {
        if (held(error)?.mode.code !== tartMissing.code) {
            throw error;
        }
    }
    await install(context, given, release);
    return over(await own(context, given));
}
