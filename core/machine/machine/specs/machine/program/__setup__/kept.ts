import { held } from '../../../../../../kernel/failure/failure.ts';
import { Machines } from '../../../../internal/application/machines.ts';
import { Keeper } from '../../../../internal/application/program.ts';
import type { Program } from '../../../../internal/application/program.ts';
import { unshared } from '../../../../internal/domain/machine.ts';
import type { Guest } from '../../__setup__/guest.ts';
import { built, shippedOf } from '../../__setup__/guest.ts';
import { Guests } from '../../__setup__/guests.ts';
import { Host } from '../../__setup__/host.adapter.ts';

export const pin = 'SHA256:Zm9yLXRoZS1ndWVzdC1kZXYtb25seS10aGlzLXByaW50';
export const version = '0.2.0';

// value: one machine of this Mac, running the system named, made by the engine as made says, its guest answering
// under the print pinned for it, and a keeper of the program handed over them, this build's by default: bytes handed
// are a program of this build recorded under their own sum.
export function kept(
    system: string,
    made: boolean,
    guest: Guest,
    given: Program | Uint8Array = built(version),
): [Keeper, Guests] {
    const program = given instanceof Uint8Array ? shippedOf(version, given) : given;
    const host = new Host(
        { name: 'dev', state: 'running', system },
        { name: 'off', state: 'stopped', system },
    );
    const guests = new Guests(
        new Map([
            ['dev', pin],
            ['off', pin],
        ]),
        new Map([
            ['dev', guest],
            ['off', guest],
        ]),
    );
    const keeper = new Keeper({
        guests: guests.port(),
        machines: new Machines({ host, pages: [], unshared }),
        made: async () => await Promise.resolve(made),
        program,
    });
    return [keeper, guests];
}

// value: the code of the failure a keep threw, empty when it threw none.
export async function codeOf(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return held(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
    return '';
}
