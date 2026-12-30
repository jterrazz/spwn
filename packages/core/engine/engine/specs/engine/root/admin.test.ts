import { writes } from '../../../../../extension/vocabulary.ts';
import type { Step } from '../../../../../extension/vocabulary.ts';
import { Effect } from '../../../../../plugin/plugin.ts';
import { noMachine } from '../../../../host/host.ts';
import { over } from '../../../composition.ts';
import type { Given } from '../../../composition.ts';

// value: the effects as the engine holds them once it is composed over them, with no part and one machine `dev`.
function heldOf(...effects: readonly Effect[]): Given['effects'] {
    let given: Given | undefined;
    over(
        { effects, started: { pid: 0, since: '', socket: '' } },
        {
            fleet: () => ({
                locate: async (_context, name) => {
                    if (name !== 'dev') {
                        throw noMachine.of(name);
                    }
                    return await Promise.resolve(name);
                },
                made: async (_context, name) => await Promise.resolve(name === 'dev'),
                names: async () => await Promise.resolve(['dev']),
            }),
            parts: (from) => {
                given = from;
                return [];
            },
        },
    );
    if (given === undefined) {
        throw new Error('the engine handed its machinery nothing');
    }
    return given.effects;
}

function thrownBy(act: () => unknown): string {
    try {
        act();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('admin', () => {
    // invariant: an admin effect is held with its steps as admin steps, each by the absolute path of its program, and
    // every one of them so; a step of it that runs as the user, names its program by no path, or reaches root by itself
    // refuses the value, and an undo that does refuses the program.
    test('an admin effect is held with every step an admin step by an absolute path, and refused otherwise', () => {
        // Given - an admin effect whose values give an admin step, a step as the user, a program by no path, or sudo
        const power = '/Library/Preferences/power.plist';
        const set = (value: string): readonly Step[] => {
            switch (value) {
                case 'user': {
                    return [writes('sleep never', ['/usr/bin/pmset', 'sleep', '0'], power)];
                }
                case 'bare': {
                    return [writes('sleep never', ['pmset', 'sleep', '0'], power).asRoot()];
                }
                case 'climb': {
                    return [writes('sleep never', ['/usr/bin/sudo', 'pmset'], power).asRoot()];
                }
                default: {
                    return [
                        writes('sleep never', ['/usr/bin/pmset', 'sleep', '0'], power).asRoot(),
                    ];
                }
            }
        };
        const undo = [writes('sleep again', ['/usr/bin/pmset', 'sleep', '1'], power).asRoot()];
        const awake = new Effect({ admin: true, name: 'awake', set, summary: 'Awake.', undo });
        const [effect] = heldOf(awake);

        // When - each value is set, and an admin effect whose undo runs as the user is composed
        const on = effect?.set?.('on').map((step) => [step.root(), step.run().join(' ')]);
        const said = ['user', 'bare', 'climb'].map((value) => thrownBy(() => effect?.set?.(value)));
        const composed = thrownBy(() =>
            heldOf(
                new Effect({
                    admin: true,
                    name: 'awake',
                    set,
                    summary: 'Awake.',
                    undo: [writes('sleep again', ['/usr/bin/pmset', 'sleep', '1'], power)],
                }),
            ),
        );

        // Then - the admin step is held as one; every other value, and the undo as the user, is refused
        expect(on).toStrictEqual([[true, '/usr/bin/pmset sleep 0']]);
        expect(said).toStrictEqual([
            'system.not-admin: sleep never: it runs as the user, and every step of an admin effect is an admin step',
            'system.not-admin: sleep never: an admin step names its program by its absolute path',
            'system.escalates: sleep never',
        ]);
        expect(composed).toContain(
            'system.not-admin: sleep again: it runs as the user, and every step of an admin effect is an admin step',
        );
    });
});
