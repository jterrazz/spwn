import { packageData } from '@spwn/test/data';
import { createMachine, defineSeed, macos, ubuntu as ubuntuSystem } from '@spwn/test/double';
import type { SystemDefinition } from '@spwn/test/double';

import type { System } from './machine.adapter.ts';

// invariant: a system of the harness is a machine of the emulator composed at each boot, held to what real runs
// attested of the package; a ground moves its user's home to the folder it names and lays its files there, and every
// other part of the account is the system's.
function systemOf(definition: SystemDefinition): System {
    return {
        boot: (ground) => {
            const seeds =
                ground === undefined
                    ? []
                    : [
                          defineSeed({
                              files: ground.files,
                              slices: {
                                  accounts: {
                                      home: ground.home,
                                      uid: definition.ground.uid ?? 0,
                                      users: definition.ground.users ?? [],
                                  },
                              },
                          }),
                      ];
            const machine = createMachine(definition, { data: packageData(), seeds });
            return { run: (argv) => machine.run({ argv }) };
        },
        name: definition.name,
    };
}

export function ubuntu(): System {
    return systemOf(ubuntuSystem);
}

export function macOS(): System {
    return systemOf(macos);
}

export function all(): readonly System[] {
    return [ubuntu(), macOS()];
}
