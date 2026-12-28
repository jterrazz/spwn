import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { keep, made, sudoer } from '../../../__tests__/machine/owned.ts';
import { own } from '../../../composition.ts';
import { interrupted } from '../../../contract/modes.ts';

const context = background();

describe('settled', () => {
    test.each(['stop', 'restart'])(
        'a machine whose start an engine never finished is freed by machines %s',
        async (way) => {
            // Given - dev stopped, with the doubt an engine that died in its private boot left on it
            const doubts = new Set(['dev']);
            const technology = Object.assign(new Technology({ name: 'dev' }), {
                pending: {
                    held: async (_context: unknown, name: string) =>
                        await Promise.resolve(doubts.has(name)),
                    reserve: async () =>
                        await Promise.resolve(async () => {
                            await Promise.resolve();
                        }),
                    settle: async (_context: unknown, name: string) => {
                        doubts.delete(name);
                        await Promise.resolve();
                    },
                },
            });
            const shelf = inProcess();
            keep(shelf, 'dev', 'linux', 'Work');
            const fleet = own({
                clock: () => made,
                open: async () => await Promise.resolve(fake(technology)),
                root: sudoer,
                shelf,
            });
            const words = new Program({ calls: fleet.calls, name: 'spwn' });

            // When - it is started, then the command the refusal names is run, then it is started if it is not up
            const answered = await words.told(context, ['machines', 'start', 'Work']);
            const booted = technology.asked();
            const [settled] = await words.told(context, ['machines', way, 'Work', '--yes']);
            if (way === 'stop') {
                await words.told(context, ['machines', 'start', 'Work']);
            }

            // Then - the refusal named the command and booted nothing, and the machine runs
            expect(answered[2]).toContain(interrupted.code);
            expect(interrupted.repair).toContain('spwn-next machines stop <machine> --yes');
            expect([booted, settled, technology.where('dev')]).toStrictEqual([[], 0, 'behind']);
        },
    );
});
