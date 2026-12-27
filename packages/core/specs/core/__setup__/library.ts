import type { Besides } from '../../../core.ts';
import type { Ran } from '../../../engine/system/contract/local.ts';
import type { Options } from './machines.ts';
import type { Guests } from './tart.ts';

const encoder = new TextEncoder();

// value: the image of a registry the Library's Machinefile starts from, held to its digest.
const base =
    'ghcr.io/cirruslabs/ubuntu@sha256:2222222222222222222222222222222222222222222222222222222222222222';

// value: the Library of the proofs: the plugin `tool`, whose install on a Debian runs apt as root, and two Machinefiles,
// `kit` and `@studio/base`, each an image that bakes it.
const plugins: ReadonlyMap<string, string> = new Map([
    ['tool', "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool]\n"],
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

// value: what the program composes beside the core, as a proof stands it: the readers of the Library above, as
// `apps/engine/program.ts` hands them; the core reads an image's recipes from the project and that Library.
export const library: NonNullable<Options['besides']> = (): Besides => ({
    library: reader(machinefiles),
    plugin: reader(plugins),
    plugins: async () => await Promise.resolve([...plugins.keys()]),
});

// value: an image of a shared source of the Library, as the store writes one: its kind, its system, the base it starts
// from, pinned, and what is cooked in it, by the names of that source's plugins.
const image = `kind: image\nsummary: 'Ubuntu 24.04.'\nsystem:\n    os: ubuntu\n    version: '24.04'\n    arch: arm64\nfrom: ${base}\ncooked: [tool]\n`;

// value: the Library of the proofs with the image `@studio/ubuntu-24.04` beside its Machinefiles, the plugin `tool` held
// in its source alone, as `@studio/tool`, and the names of the images it holds, as `apps/engine/program.ts` hands them.
export const imaged: NonNullable<Options['besides']> = (): Besides => ({
    images: async () => await Promise.resolve(['@studio/ubuntu-24.04']),
    library: reader(new Map([...machinefiles, ['@studio/ubuntu-24.04', image]])),
    plugin: reader(new Map([['@studio/tool', plugins.get('tool') ?? '']])),
    plugins: async () => await Promise.resolve(['@studio/tool']),
});

// value: a base of the same registry the Library's own `@studio/kit` image pins, another than the Machinefiles'.
export const otherBase = `ghcr.io/cirruslabs/ubuntu@sha256:${'4'.repeat(64)}`;

// value: the Library of the proofs with the images named beside its Machinefiles, each by its Library name and its
// file's bytes.
export function shelving(held: ReadonlyMap<string, string>): NonNullable<Options['besides']> {
    return (): Besides => ({
        images: async () => await Promise.resolve([...held.keys()]),
        library: reader(new Map([...machinefiles, ...held])),
        plugin: reader(plugins),
        plugins: async () => await Promise.resolve([...plugins.keys()]),
    });
}

// value: the Library of the proofs with an image `@studio/kit` of another base beside the Machinefile `kit`: the
// image a Library source holds under the name of one the owner builds from his own Machinefile.
export const kitted = shelving(
    new Map([
        ['@studio/kit', `kind: image\nsummary: 'Another kit.'\nfrom: ${otherBase}\ncooked: []\n`],
    ]),
);

// value: the host key every guest of the proofs prints at its boot.
const hostKey = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIG+bdEtsnK57StLhS+r8K/k6g/HkvwCSWkzXgEapIQ4Z';

function said(output: string, exit = 0): Ran {
    return { errors: '', exit, output };
}

// value: what a Debian guest answers each command the bricks run in it, none run as root: a plan's read of apt's
// archive into the folder its plans keep included.
const known: readonly (readonly [RegExp, Ran])[] = [
    [/^uname -s$/u, said('Linux\n')],
    [/ssh_host_ed25519_key\.pub$/u, said(`${hostKey}\n`)],
    [/^\/bin\/sync$/u, said('')],
    [
        /^\/bin\/sh -c umask 077; export LC_ALL=C\n[^]*apt-get -q /u,
        said('/home/me/.cache/spwn-next/apt\n'),
    ],
    [/^apt-cache (?:-o \S+ -o \S+ )?show /u, said('Package: tool\nVersion: 1.0\n')],
    [
        /^apt-get .*--print-uris install /u,
        said('The following NEW packages will be installed:\n   tool (1.0)\n'),
    ],
    [/^dpkg-query .*Status/u, said('')],
    [/^dpkg-query /u, said('', 1)],
];

// value: a Debian guest of the proofs, which the double of `tart` cannot stand: it boots, prints its host key, says its
// system, to root as to anybody, reports `tool` installed once apt ran in that guest, and lets `sudo -n` run anything, writing each command run as
// root in `rooted`, by the machine it ran in.
export function debian(rooted: string[]): Guests {
    return {
        address: '192.168.64.7',
        answers: (name, command) => {
            const line = command.join(' ');
            if (command[0] === 'sudo') {
                rooted.push(`${name}: ${command.slice(command.indexOf('--') + 1).join(' ')}`);
                return said(line.endsWith('ssh_host_ed25519_key.pub') ? `${hostKey}\n` : '');
            }
            if (
                command[0] === 'dpkg-query' &&
                rooted.includes(
                    `${name}: /usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove tool=1.0`,
                )
            ) {
                return said(line.includes('Version') ? '1.0\n' : 'tool\tinstall ok installed\n');
            }
            return known.find(([asked]) => asked.test(line))?.[1];
        },
        boots: true,
        registry: 'ubuntu',
    };
}
