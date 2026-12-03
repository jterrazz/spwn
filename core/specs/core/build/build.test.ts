import { admitting, presenting } from '../../../engine/device/contract/presented.ts';
import { rooted } from '../../../engine/engine/composition.ts';
import { createRoot, realKernel } from '../../../engine/system/composition.ts';
import { defineKey } from '../../../extension/key.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { held } from '../../../kernel/failure/failure.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { writes } from '../../../kernel/step/step.ts';
import { baked, compose } from '../../../machine/machinefile/composition.ts';
import {
    machineOf,
    projectOf,
} from '../../../machine/machinefile/specs/machinefile/__setup__/proofs.ts';
import { device } from '../__setup__/bench.ts';

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: a key of the proofs baked in an image whose one step is an admin step.
const lifted = defineKey({
    name: 'lifted',
    wanted: wire.text(),
    plan: async (_context, _machine, wanted) =>
        await Promise.resolve([
            writes(`install ${wanted} as root`, ['apt-get', 'install', wanted]).asRoot(),
        ]),
    phase: 'image',
});

// value: every code along the chain of a failure, outermost first.
function codes(error: unknown): readonly string[] {
    const said: string[] = [];
    for (let at: unknown = error; held(at) !== undefined; at = held(at)?.unwrap()) {
        said.push(held(at)?.mode.code ?? '');
    }
    return said;
}

describe('build', () => {
    test('a far image build whose Machinefile holds an admin step answers system.root-refused: the port of root the core hands its bake refuses a paired Mac before anything is read or run', async () => {
        // Given - the bake as the core composes it, over the one port of root made on the real kernel, and a build guest
        const project = await projectOf({ Machinefile: 'lifted: git\n' });
        const port = rooted(createRoot(kernel));
        const made: string[] = [];
        const root = port(async (_context, name) => {
            made.push(name);
            return await Promise.resolve(true);
        });
        const keys = [lifted];
        const guest = machineOf('build', compose(project.files, keys, root));
        const bake = baked({
            keys,
            library: undefined,
            open: async () => await Promise.resolve(guest),
            project: project.files,
            root,
        });
        const paired = admitting(presenting(background(), device), {
            channels: [],
            fingerprint: 'SHA256:proof',
            name: 'mini',
            paired: '1970-01-01T00:00:00Z',
        });

        // When - a paired Mac's build bakes the file into the guest
        let failed: unknown;
        try {
            await bake(paired, 'build', 'Machinefile');
        } catch (error) {
            failed = error;
        }

        // Then - refused as root refused, and nothing was read of the guest's record nor run in it
        expect([codes(failed).includes('system.root-refused'), made, guest.ran]).toStrictEqual([
            true,
            [],
            [],
        ]);
    });
});
