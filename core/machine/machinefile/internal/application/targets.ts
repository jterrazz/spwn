import type { Traits } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { noTarget } from '../../contract/modes.ts';
import { chosen } from '../../contract/preview.ts';
import type { Change, PreviewInput, Target, Unknown } from '../../contract/preview.ts';
import { changedOf } from '../domain/covering.ts';
import type { Declared } from '../domain/machinefile.ts';
import type { Files, Holds } from './gateway/files.ts';
import type { Foresee } from './gateway/foresee.ts';
import type { Shown } from './presses.ts';

const linux = { arch: '', role: 'guest', system: 'linux', version: '' } as const;

// value: what a guest of each system a preview may name says it is.
export const systems: ReadonlyMap<string, Traits> = new Map([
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

// value: the document a file gives a key, read; nothing for a key it does not give.
function documentOf(declared: Declared, key: string): unknown {
    return JSON.parse(declared.get(key) ?? 'null');
}

// value: the system a file asks to be built on, `vm.image.system`, which the file of an image is read as.
function builtOn(declared: Declared): Holds | undefined {
    let read: unknown = documentOf(declared, 'vm');
    for (const word of ['image', 'system']) {
        read = typeof read === 'object' && read !== null ? Reflect.get(read, word) : undefined;
    }
    return typeof read === 'string' && read !== '' ? { os: read } : undefined;
}

// value: how the system a file asks for is found: the files its image is read from, and the family of an image this Mac
// knows by its name, empty for one it does not.
export type Asking = {
    readonly files: Pick<Files, 'holds'>;
    readonly known: Foresee['known'];
};

type Asked = { readonly by: Target['by']; readonly holds: Holds };

// invariant: a file asks for the system of the image it names: the one the image's own file says, or else the one this
// Mac knows that image by, as a create makes a machine of it. A file that names no image asks for the system it is
// built on, when it is an image or builds one. A file that says none of it asks for nothing, and Linux is assumed.
async function askedBy(
    { files, known }: Asking,
    context: Context,
    file: string,
    declared: Declared,
): Promise<Asked> {
    const image = documentOf(declared, 'image');
    if (typeof image === 'string' && image !== '') {
        const said = await files.holds?.(context, image);
        const os = said?.os ?? (await known(context, image.slice(image.lastIndexOf('/') + 1)));
        if (os !== '') {
            return { by: 'image', holds: said ?? { os } };
        }
    }
    const holds = (await files.holds?.(context, file)) ?? builtOn(declared);
    return holds === undefined ? { by: 'assumed', holds: { os: 'linux' } } : { by: 'file', holds };
}

// invariant: a system typed is the one planned for, whatever the file asks, and then nothing of the file's own is taken
// for it. Otherwise the file is asked, and a version or an architecture typed wins over the one its image says.
export async function targetOf(
    asking: Asking,
    context: Context,
    input: PreviewInput,
    declared: Declared,
): Promise<{ readonly facts: Traits; readonly target: Target }> {
    const { by, holds }: Asked =
        input.system === ''
            ? await askedBy(asking, context, input.machinefile, declared)
            : { by: 'flag', holds: { os: input.system } };
    const traits = systems.get(holds.os);
    if (traits === undefined) {
        throw noTarget.of(holds.os);
    }
    const release = input.release === '' ? (holds.version ?? '') : input.release;
    const arch = input.arch === '' ? (holds.arch ?? '') : input.arch;
    return {
        facts: { ...traits, arch, version: release },
        target: {
            by,
            system: traits.system,
            ...(traits.distro === '' ? {} : { distro: traits.distro }),
            ...(release === '' ? {} : { release }),
            ...(arch === '' ? {} : { arch: archOf(arch) }),
        },
    };
}

// value: what only the machine can say of any preview: the versions its managers choose, what its image already holds,
// the system when nobody named it, and the parts of it that nobody said.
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
        ...(target.by === 'assumed'
            ? [
                  {
                      key: '',
                      kind: 'target' as const,
                      says: 'the system: the file names none, nor does its image, so Linux is assumed',
                  },
              ]
            : []),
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
