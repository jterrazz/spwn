import { integration, kernelCases } from '../kernel.specification.ts';
import { processOf, provenBranches } from './__setup__/emulated.ts';
import { fileVerbs } from './__setup__/verbs.ts';

const systems = ['linux', 'darwin'] as const;

// value: every branch a kernel case names, by the system it names it on, as `<system> <branch>`.
function named(): ReadonlySet<string> {
    return new Set(
        kernelCases(fileVerbs).flatMap((laid) =>
            systems.flatMap((system) =>
                (laid.branches?.[system] ?? []).map((branch) => `${system} ${branch}`),
            ),
        ),
    );
}

// invariant: branch strictness (TEST-SYSTEM 2.4): every answer of an emulated verb comes through a named branch, every
// branch is named by a kernel case on the system it answers on, every case run on both kernels, and an answer through a
// branch no case names is refused, never given.
describe('branches', () => {
    test('every branch the emulated kernel answers through is named by a kernel case on that system', async () => {
        // Given - the branches every kernel case names, and the branches the emulated kernel holds as proven
        const cases = named();
        const result = await integration.call(({ linux }) => provenBranches(linux));

        // Then - no branch the emulated kernel holds is left unnamed
        expect(result.value.filter((each) => !cases.has(each))).toStrictEqual([]);
    });

    test('every branch a kernel case names is one the emulated kernel holds on that system', async () => {
        // Given - the branches the emulated kernel holds
        const result = await integration.call(({ linux }) => provenBranches(linux));
        const held = new Set(result.value);

        // Then - no case names a branch it does not hold
        expect([...named()].filter((each) => !held.has(each))).toStrictEqual([]);
    });

    test('the proven branches a kernel hands out cannot be added to or widened at run time', async () => {
        // Given - the table of proven branches an emulated process hands out
        const result = await integration.call(({ linux }) => processOf(linux).branches);
        const branches = result.value;

        // Then - a branch added, or a system added to a proven one, throws
        expect(() =>
            Object.defineProperty(branches.proven, 'unlinkat/guessed', { value: ['linux'] }),
        ).toThrow(TypeError);
        expect(() =>
            Reflect.apply(Array.prototype.push, branches.proven['flock/done'], ['linux']),
        ).toThrow(TypeError);
        expect(branches.proven['unlinkat/guessed']).toBeUndefined();
    });

    test('every case of the files names the branches its calls go through', () => {
        // Given - the kernel cases of the files
        const unnamed = kernelCases(fileVerbs)
            .filter((laid) => laid.branches === undefined)
            .map((laid) => laid.path.split('/cases/')[1] ?? laid.path);

        // Then - none leaves its branches unsaid
        expect(unnamed).toStrictEqual([]);
    });
});
