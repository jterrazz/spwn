import { packageData } from '@spwn/test/data';
import { composeMachine, defineSeed, defineSystem, macos, ubuntu } from '@spwn/test/double';
import type { SystemDefinition } from '@spwn/test/double';

import type { System } from '../../__setup__/machine.adapter.ts';

// invariant: a system of the harness is a machine of the emulator composed at each boot, held to what real runs
// attested of the package; a ground moves its user's home to the folder it names, runs it in the folder it names, and
// lays its files there, and every other part of the account is the system's.
export function systemOf(definition: SystemDefinition): System {
    return {
        boot: (ground) => {
            const seeds =
                ground === undefined
                    ? []
                    : [
                          defineSeed({
                              files: ground.files,
                              states: {
                                  accounts: {
                                      home: ground.home,
                                      uid: definition.ground.uid ?? 0,
                                      users: definition.ground.users ?? [],
                                  },
                              },
                          }),
                      ];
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

export const systems = [systemOf(ubuntu), systemOf(macos)];

// value: what a proof of an extension lays a system of the kit with: the two systems' definitions, the maker of one
// with a ground of the proof's, and how a proof ends with no refusal of the kit left unread.
export { defineSystem, macos, ubuntu };
export { settled } from '@spwn/test/double';
export type { SystemDefinition };
