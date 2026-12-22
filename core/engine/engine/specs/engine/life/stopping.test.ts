import { example } from '@spwn/extensions/example';

import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { over } from '../../../composition.ts';

const quit = ['engine', 'quit', '--stop-machines', '--yes'];

// value: a quit asked to stop dev, lab and web, where lab's stop throws what it is handed.
async function quitting(thrown: unknown): Promise<string> {
    const core = over(
        { started: { pid: 41, since: '', socket: '' } },
        {
            fleet: () => ({
                names: async () => await Promise.resolve(['web', 'lab', 'dev']),
                stop: async (_context, machine) => {
                    await Promise.resolve();
                    if (machine === 'lab') {
                        throw thrown;
                    }
                    return true;
                },
            }),
        },
        example(),
    );
    const program = new Program({ calls: core.calls, name: 'spwn' });
    const told = await program.told(background(), quit).catch((error: unknown) => [String(error)]);
    return String(told.at(-1));
}

describe('stopping', () => {
    test('a quit names the machines already stopped whatever ends it, and never the words of a slip of the code', async () => {
        // Given - a stop that ends on an error no declaration names, then one that ends on a slip of the code
        const undeclared = new Error('the hypervisor went away');
        const slip = new TypeError('words it was handed');

        // When - each ends the quit after dev was stopped
        const refusals = [await quitting(undeclared), await quitting(slip)];

        // Then - both name dev as stopped and web as never asked, and the first alone says its cause
        expect(refusals).toStrictEqual([
            'call.undeclared-failure: engine.quit: failure.unexpected: already stopped: dev; not asked: web: the hypervisor went away',
            'call.undeclared-failure: engine.quit: failure.unexpected: already stopped: dev; not asked: web',
        ]);
    });
});
