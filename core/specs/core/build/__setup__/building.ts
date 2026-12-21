import { debian, library } from '../../__setup__/library.ts';
import { fleet } from '../../__setup__/machines.ts';
import type { Fleet } from '../../__setup__/machines.ts';
import type { Guests } from '../../__setup__/tart.ts';

// value: the Debian guests of the proofs, whose manager holds `tool` once apt installed it as root in that guest, as
// the oracle's system of the proofs says after an install.
export function baking(rooted: string[]): Guests {
    const guests = debian(rooted);
    return {
        ...guests,
        answers: (name, command) => {
            const held = rooted.some(
                (line) => line.startsWith(`${name}: `) && line.includes('apt-get'),
            );
            return command[0] === 'dpkg-query' && held
                ? { errors: '', exit: 0, output: '1.0\n' }
                : guests.answers?.(name, command);
        },
    };
}

// value: the composed core over the machine of the double that stands for an image of a registry, its Library the
// proofs' own (the plugin `tool`, the Machinefiles `kit` and `@studio/base`, each baking it), and its build guests a
// Debian; every command a guest ran as root.
export async function building(): Promise<{ readonly on: Fleet; readonly rooted: string[] }> {
    const rooted: string[] = [];
    const on = await fleet([{ name: 'ubuntu', recorded: false, running: false, whole: true }], {
        besides: library,
        guests: baking(rooted),
    });
    return { on, rooted };
}
