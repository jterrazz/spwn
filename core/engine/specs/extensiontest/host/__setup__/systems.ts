import { packageData } from '@spwn/test/data';
import { composeMachine, defineSeed, defineSystem, macos, ubuntu } from '@spwn/test/double';
import type { SystemDefinition } from '@spwn/test/double';

import type { Ground, System } from '../../__setup__/machine.adapter.ts';

function accountsOf(definition: SystemDefinition, ground: Ground): Record<string, unknown> {
    return {
        accounts: {
            home: ground.home,
            uid: definition.ground.uid ?? 0,
            users: definition.ground.users ?? [],
        },
    };
}

// invariant: a system of the harness is a machine of the emulator composed at each boot, held to what real runs
// attested of the package; a ground moves its user's home to the folder it names, runs it in the folder it names, and
// lays its files there, and every other part of the account is the system's. The states a proof lays, each by the name
// of its state of the package (`network`: the ports that listen, the tailnet's node and what it serves), are laid at
// every boot beside the ground's.
export function systemOf(
    definition: SystemDefinition,
    states: Readonly<Record<string, unknown>> = {},
): System {
    return {
        boot: (ground) => {
            const laid = {
                ...(ground === undefined ? {} : accountsOf(definition, ground)),
                ...states,
            };
            const seeds =
                Object.keys(laid).length === 0
                    ? []
                    : [defineSeed({ files: ground?.files ?? {}, states: laid })];
            const grounded =
                ground === undefined
                    ? definition
                    : defineSystem({
                          ...definition,
                          ground: { ...definition.ground, workdir: ground.workdir },
                      });
            const machine = composeMachine(grounded, { data: packageData(), seeds });
            return { run: (argv) => machine.run({ argv }) };
        },
        name: definition.name,
    };
}

// value: the two systems of the harness, Ubuntu then macOS, each booted with the states a proof lays.
export function systemsOf(states: Readonly<Record<string, unknown>>): readonly System[] {
    return [systemOf(ubuntu, states), systemOf(macos, states)];
}

export const systems = systemsOf({});

// value: what a proof of an extension lays a system of the kit with: the two systems' definitions, the maker of one
// with a ground of the proof's, and how a proof ends with no refusal of the kit left unread.
export { defineSystem, macos, ubuntu };
export { settled } from '@spwn/test/double';
export type { SystemDefinition };
