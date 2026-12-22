import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { compose } from '../../../composition.ts';
import { escalates } from './guard.ts';
import { homeless } from './home.adapter.ts';
import { Shelf } from './shelf.adapter.ts';

const encoder = new TextEncoder();

// value: a Mac of the proofs that holds Bun, with one plugin, `bunned`, installed by Bun, and what Bun's registry answers of its name;
// Bun installs it bare, or at the 3.1.0 its registry holds it at.
export function bunned(answer: string, exit: number): Machine {
    const manifest = encoder.encode(
        "kind: plugin\nsummary: 'By bun.'\napp:\n    install:\n        bun: tool\n",
    );
    const part = compose({
        escalates,
        plugin: async (_context, name) =>
            await Promise.resolve(
                name === 'bunned'
                    ? ([manifest, true] as const)
                    : ([new Uint8Array(), false] as const),
            ),
        plugins: async () => await Promise.resolve(['bunned']),
        shelf: new Shelf(),
    });
    return homeless(newMachine('mac', part))
        .answer('Darwin\n', 0, 'uname', '-s')
        .answer('', 0, 'brew', 'list', '--cask')
        .answer('1.4.5\n', 0, 'bun', '--version')
        .answer('', 0, 'bun', 'pm', 'ls', '-g')
        .answer(answer, exit, 'bun', 'pm', 'view', 'tool', '--json')
        .answer('', 0, 'bun', 'add', '-g', 'tool')
        .answer('', 0, 'bun', 'add', '-g', 'tool@3.1.0');
}
