import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { providerOf } from '../../../internal/domain/providers/registry.ts';
import { bunWords } from './bun.adapter.ts';

const asks = providerOf('bun')?.globals?.asks ?? [];
const holding =
    '/it node_modules (1 installed)\n└── tool@3.1.0\n==lock==\n==kept==\n==file==\n{"dependencies":{"tool":"3.1.0"}}\n';

// value: a machine that holds a Bun with no global package, whose registry's `tool` brings no command, and that installs
// it at 3.1.0: its list then holds it.
export function withEmptyBun(machine: Machine): Machine {
    const { run } = machine;
    Object.defineProperty(machine, 'run', {
        value: async (...[context, ...given]: Parameters<typeof run>) => {
            const words = bunWords(given);
            const answer = await run(context, ...words);
            if (words.join(' ').endsWith('bun add -g tool@3.1.0')) {
                machine.answer(holding, 0, ...asks);
            }
            return answer;
        },
    });
    return machine
        .answer('1.4.5\n', 0, 'bun', '--version')
        .answer('/it node_modules (0 installed)\n', 0, ...asks)
        .answer('{"name":"tool"}\n', 0, 'bun', 'pm', 'view', 'tool@3.1.0', '--json')
        .answer('', 0, 'bun', 'add', '-g', 'tool@3.1.0');
}
