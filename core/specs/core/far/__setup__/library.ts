import type { Besides } from '../../../../core.ts';
import type { Ran } from '../../../../engine/system/contract/local.ts';
import { resolved } from '../../../../machine/machinefile/composition.ts';
import type { Options } from '../../__setup__/machines.ts';
import type { Guests } from '../../__setup__/tart.ts';

const encoder = new TextEncoder();

// value: the image of a registry the Library's Machinefile starts from, held to its digest.
const base =
    'ghcr.io/cirruslabs/ubuntu@sha256:2222222222222222222222222222222222222222222222222222222222222222';

// value: the Library of the proofs: the plugin `tool`, whose install on a Debian runs apt as root, and two Machinefiles,
// `kit` and `@studio/base`, each an image that bakes it.
const plugins: ReadonlyMap<string, string> = new Map([
    [
        'tool',
        "kind: plugin\nsummary: 'A tool.'\napp:\n    methods:\n        - family: debian\n          needs: [sudo]\n          apt: [tool]\n",
    ],
]);
const recipe = `kind: machinefile\nsummary: 'A machine with a tool.'\nvm:\n    image:\n        from: ${base}\n        bake: [tool]\n`;
const machinefiles: ReadonlyMap<string, string> = new Map([
    ['kit', recipe],
    ['@studio/base', recipe],
]);

function reader(
    held: ReadonlyMap<string, string>,
): (context: unknown, name: string) => Promise<readonly [Uint8Array, boolean]> {
    return async (_context, name) => {
        const raw = held.get(name);
        return await Promise.resolve([encoder.encode(raw ?? ''), raw !== undefined] as const);
    };
}

// value: what the program composes beside the core, as a proof stands it: the readers of the Library above, and the
// recipes of an image read from the project and that Library, as `app/engine/program.ts` hands them.
export const library: NonNullable<Options['besides']> = (project): Besides => ({
    library: reader(machinefiles),
    plugin: reader(plugins),
    plugins: async () => await Promise.resolve([...plugins.keys()]),
    recipes: resolved(project, reader(machinefiles)),
});

// value: the host key every guest of the proofs prints at its boot.
const hostKey = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIG+bdEtsnK57StLhS+r8K/k6g/HkvwCSWkzXgEapIQ4Z';

function said(output: string, exit = 0): Ran {
    return { errors: '', exit, output };
}

// value: what a Debian guest answers each command the bricks run in it, none run as root.
const known: readonly (readonly [RegExp, Ran])[] = [
    [/^uname -s$/u, said('Linux\n')],
    [/ssh_host_ed25519_key\.pub$/u, said(`${hostKey}\n`)],
    [/^apt-cache show /u, said('Package: tool\nVersion: 1.0\n')],
    [/^dpkg-query /u, said('', 1)],
];

// value: a Debian guest of the proofs, which the double of `tart` cannot stand: it boots, prints its host key, says its
// system, holds `tool` in its archive and not installed, and lets `sudo -n` run anything, writing each command run as
// root in `rooted`, by the machine it ran in.
export function debian(rooted: string[]): Guests {
    return {
        address: '192.168.64.7',
        answers: (name, command) => {
            const line = command.join(' ');
            if (command[0] === 'sudo') {
                rooted.push(`${name}: ${command.slice(command.indexOf('--') + 1).join(' ')}`);
                return said('');
            }
            return known.find(([asked]) => asked.test(line))?.[1];
        },
        boots: true,
        registry: 'ubuntu',
    };
}
