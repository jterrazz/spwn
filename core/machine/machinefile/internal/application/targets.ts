import type { Traits } from '../../../../extension/machine.ts';
import { chosen } from '../../contract/preview.ts';
import type { Change, Target, Unknown } from '../../contract/preview.ts';
import { changedOf } from '../domain/covering.ts';
import type { Shown } from './presses.ts';

const linux = { arch: '', role: 'guest', system: 'linux', version: '' } as const;

// value: what a guest of each system a preview may name says it is.
export const systems: ReadonlyMap<string, Traits> = new Map([
    ['', { ...linux, distro: '', like: [] }],
    ['linux', { ...linux, distro: '', like: [] }],
    ['ubuntu', { ...linux, distro: 'ubuntu', like: ['debian'] }],
    ['debian', { ...linux, distro: 'debian', like: [] }],
    ['macos', { ...linux, distro: 'macos', like: [], system: 'macos' }],
]);

// value: the one name of an architecture a guest and a person spell in two.
const spelled = new Map([
    ['aarch64', 'arm64'],
    ['amd64', 'x86_64'],
]);

export function archOf(word: string): string {
    return spelled.get(word) ?? word;
}

// value: what only the machine can say of any preview: the versions its managers choose, what its image already holds,
// and the parts of its system that were not asked.
export function unspoken(
    target: Target,
    plugins: readonly { readonly packages: readonly { readonly version: string }[] }[],
): readonly Unknown[] {
    const picks = plugins.some((one) => one.packages.some((each) => each.version === chosen));
    const left = [
        ...(target.release === undefined ? ['version'] : []),
        ...(target.arch === undefined ? ['architecture'] : []),
    ];
    return [
        ...(picks
            ? [
                  {
                      key: '',
                      kind: 'chosen' as const,
                      says: `the version of each package said to be ${chosen}`,
                  },
              ]
            : []),
        {
            key: '',
            kind: 'held',
            says: 'what the image already holds: a step it makes needless is left out of the plan',
        },
        ...(left.length === 0
            ? []
            : [
                  {
                      key: '',
                      kind: 'target' as const,
                      says: `the ${left.join(' and the ')} of the system: none was given`,
                  },
              ]),
    ];
}

// value: how the machine and its file are not the ones previewed, each part said.
export function elsewhere(seen: Shown, file: string, facts: Traits): readonly Change[] {
    const { target } = seen;
    const asked = [
        ['system', target.system, facts.system],
        ['distribution', target.distro, facts.distro],
        ['version', target.release, facts.version],
        ['architecture', target.arch, archOf(facts.arch)],
    ] as const;
    return [
        ...(seen.file === file
            ? []
            : changedOf('target', file, `the preview is of ${seen.file}, not of ${file}`)),
        ...asked
            .filter(([, wanted, is]) => wanted !== undefined && wanted !== is)
            .flatMap(([part, wanted = '', is]) =>
                changedOf(
                    'target',
                    part,
                    `the preview is for the ${part} ${wanted}, and the machine says ${is === '' ? 'none' : is}`,
                ),
            ),
    ];
}
