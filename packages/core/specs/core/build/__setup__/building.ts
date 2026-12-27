import { debian, library } from '../../__setup__/library.ts';
import { fleet } from '../../__setup__/machines.ts';
import type { Fleet } from '../../__setup__/machines.ts';

export const baking = debian;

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
