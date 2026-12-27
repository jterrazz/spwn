import { example } from '@spwn/extensions/example';

import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { over } from '../../../composition.ts';
import type { Process } from '../../../composition.ts';
import { doctor } from '../../../internal/application/doctor.ts';

type Told = {
    readonly ask: (...args: readonly string[]) => Promise<readonly [number, string]>;
    readonly ends: (readonly [boolean, boolean | undefined])[];
};

// value: an engine whose program was replaced or not, or by one that cannot open for the cause given, that runs the
// operations given, and each end it was asked.
function engine(replaced: boolean | string, ...running: readonly string[]): Told {
    const ends: (readonly [boolean, boolean | undefined])[] = [];
    const process: Process = {
        answers: () => true,
        end: (again, anew) => {
            ends.push([again, anew]);
            return true;
        },
        held: () => true,
        replaced: async () => await Promise.resolve(replaced !== false),
        running: () => running,
        unfit: async () => await Promise.resolve(typeof replaced === 'string' ? replaced : ''),
    };
    const core = over({ process, started: { pid: 41, since: '', socket: '' } }, {}, example());
    const program = new Program({ calls: core.calls, name: 'spwn' });
    return {
        ask: async (...args) => {
            const [exit, answered, refused] = await program.told(background(), ['engine', ...args]);
            return [exit, `${answered}${refused}`];
        },
        ends,
    };
}

describe('renewed', () => {
    test('a restart opens the program that replaced the one that runs, and its plan and its answer say it', async () => {
        // Given - an engine whose program was replaced
        const { ask, ends } = engine(true);

        // When - its restart is planned, then asked
        const [, plan] = await ask('restart', '--plan');
        const [exit, answered] = await ask('restart');

        // Then - both say the app opens again, and the end asks for the new program
        expect([exit, ends]).toStrictEqual([0, [[true, true]]]);
        expect(
            [plan, answered].map((one) => one.includes('the app itself opens again')),
        ).toStrictEqual([true, true]);
    });

    test('a restart that would open the new program is refused while an act runs, whatever word it is given', async () => {
        // Given - a replaced engine that runs an act, and one that was not replaced
        const replaced = engine(true, 'machines.create');
        const same = engine(false, 'machines.create');

        // When - each is asked to restart with its question answered
        const [exit, refused] = await replaced.ask('restart', '--yes');
        const [plain] = await same.ask('restart', '--yes');

        // Then - the first is not ended and names what runs, the second restarts as before
        expect([exit === 0, replaced.ends, plain, same.ends]).toStrictEqual([
            false,
            [],
            0,
            [[true, false]],
        ]);
        expect(refused).toContain('machines.create');
    });

    test('a new program that cannot open is said by its cause, and what runs goes on', async () => {
        // Given - an engine whose app is replaced by one still being copied
        const { ask, ends } = engine('the copy is not whole');

        // When - its restart is planned, then asked
        const told = [await ask('restart', '--plan'), await ask('restart')];

        // Then - both are refused with the cause, neither says the app opens again, and nothing ends
        expect(
            told.map(([exit, said]) => [
                exit,
                said.includes('engine.unfit-app') && said.includes('the copy is not whole'),
                said.includes('opens again'),
            ]),
        ).toStrictEqual([
            [2, true, false],
            [2, true, false],
        ]);
        expect(ends).toStrictEqual([]);
    });

    test('the status and the doctor say the program that runs is not the one installed, and only then', async () => {
        // Given - the status and the doctor of an engine replaced, and of one that was not
        const said = [true, false].map(async (replaced) => {
            const [, status] = await engine(replaced).ask('status');
            const { findings } = await doctor(
                background(),
                { path: '' },
                {
                    names: async () => await Promise.resolve([]),
                    process: {
                        answers: () => true,
                        held: () => true,
                        replaced: async () => await Promise.resolve(replaced),
                    },
                },
            );
            return [status.includes('still the program before'), findings.map((one) => one.check)];
        });

        // Then - the first is told with the restart that opens the new one, the second told nothing
        await expect(Promise.all(said)).resolves.toStrictEqual([
            [true, ['engine']],
            [false, []],
        ]);
    });
});
