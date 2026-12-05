import { Key } from '../../../../../extension/key.ts';
import type { Machine } from '../../../../../extension/machine.ts';
import { writes } from '../../../../../extension/vocabulary.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { keyOf } from '../../../composition.ts';
import { noRecipe } from '../../../contract/modes.ts';
import { base, code, from } from '../__setup__/images.ts';

const context = background();

async function nothing(): Promise<never> {
    return await Promise.reject(new Error('no machine'));
}

// value: a machine no proof of this file reaches: the key `vm` plans with no machine in mind.
const nowhere: Machine = {
    address: nothing,
    configuration: () => new Map(),
    engine: () => 0,
    entries: nothing,
    facts: () => ({ arch: '', distro: '', like: [], role: 'host', system: '', version: '' }),
    guest: () => false,
    history: nothing,
    home: nothing,
    installed: nothing,
    name: () => '',
    read: nothing,
    remember: nothing,
    remove: nothing,
    root: nothing,
    run: nothing,
    turn: nothing,
    turnedOn: nothing,
};

// value: the key that installs plugins, as the key `vm` is handed it: each list it is asked to install is kept, and it
// answers one step per plugin, carried out by an act it counts.
class Installs {
    readonly asked: string[] = [];
    readonly gone: (readonly string[])[] = [];
    carried = 0;

    key(): Key {
        return new Key({
            name: 'plugins',
            prepare: async (_context, _machine, wanted, gone) => {
                this.asked.push(wanted);
                this.gone.push(gone);
                const names = JSON.parse(wanted) as unknown;
                const listed = Array.isArray(names) ? names.map(String) : [];
                return await Promise.resolve({
                    carry: async () => {
                        this.carried += 1;
                        return await Promise.resolve([[], undefined] as const);
                    },
                    removes: [],
                    steps: listed.map((name) =>
                        writes(`install ${name}`, ['apt-get', 'install', '-y', name]).asRoot(),
                    ),
                });
            },
        });
    }
}

describe('key', () => {
    test('testTheKeyVMBakesThroughTheKeyThatInstallsPlugins', async () => {
        // Given - the key vm handed the key that installs plugins, and a document that bakes git and mise
        const installer = new Installs();
        const vm = keyOf(installer.key());
        const baking = `{"image":{"from":"${base}","bake":["git","mise"]}}`;

        // When - it is accepted, prepared, carried out, and a document that bakes nothing is prepared
        const accepted = vm.accepts?.(baking);
        const prepared = await vm.prepare?.(context, nowhere, baking, ['node']);
        const carried = await prepared?.carry?.(context, nothing);
        const none = await vm.prepare?.(context, nowhere, from(base).get('vm') ?? '', []);
        const unhanded = await code(
            keyOf(new Key({ name: 'plugins' })).prepare?.(context, nowhere, baking, []) ??
                Promise.resolve(),
        );

        // Then - in the image phase, the plugins key alone installs exactly what is baked, and a bake no key installs is refused
        expect([
            vm.phase,
            accepted,
            prepared?.steps.length,
            installer.asked,
            installer.gone,
            carried?.[1],
            installer.carried,
            none?.steps.length,
            unhanded,
        ]).toStrictEqual([
            'image',
            undefined,
            2,
            ['["git","mise"]'],
            [[]],
            undefined,
            1,
            0,
            noRecipe.code,
        ]);
    });

    test.each([
        ['"resources":{"cpus":4}', 'machines create --cpus'],
        ['"lifetime":"ephemeral"', 'machines create --ephemeral'],
        ['"network":"nat"', 'machines create --network'],
        ['"disk":"20G"', 'unknown field'],
        ['"image":{"run":["x"]},"z":1', 'unknown field'],
    ] as const)('testTheRetiredWordsOfVMAreRefusedWithWhatToWriteInstead: %s', (word, instead) => {
        // Given - the key vm, and a document that says the word
        const vm = keyOf(new Key({ name: 'plugins' }));
        const document = word.startsWith('"image"')
            ? `{${word}}`
            : `{"image":{"from":"${base}"},${word}}`;

        // When - the document is accepted
        const refused = vm.accepts?.(document);

        // Then - it is refused, saying what to write instead
        expect(refused?.message.includes(instead)).toBe(true);
    });
});
