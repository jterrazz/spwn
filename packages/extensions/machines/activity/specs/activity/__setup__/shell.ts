import type { System } from '@spwn/core/engine/extensiontest';

import { asked, naming, reading } from '../../../internal/domain/asking.ts';

type Emulated = ReturnType<System['boot']>;

// value: what one program of a script said, closed by the mark the script closes it with.
function marked(machine: Emulated, part: string, command: string): string {
    const { exit, stdout } = machine.run(command.split(' '));
    return `${stdout}\n== ${part} ${String(exit)}\n`;
}

// invariant: the emulated system runs no shell, so the one script of a sample is answered program by program, each by
// the machine as it models it; `cause/asked.test.ts` holds the script itself, run by a real shell, to this answer.
export function shelled(system: System): System {
    return {
        boot: (ground) => {
            const machine = system.boot(ground);
            return {
                run: (argv) => {
                    if (argv.join(' ') !== `/bin/sh -c ${reading}`) {
                        return machine.run(argv);
                    }
                    const named = marked(machine, 'kernel', naming);
                    const parts = asked[named.startsWith('Darwin') ? 'macos' : 'linux'];
                    const said = Object.entries(parts).map(([part, command]) =>
                        marked(machine, part, command),
                    );
                    return { exit: 0, stderr: '', stdout: [named, ...said].join('') };
                },
            };
        },
        name: system.name,
    };
}
