import type { Command, Ran } from '../../../../../engine/system/contract/local.ts';
import { steppingOn } from '../../../../../kernel/call/stepping.ts';
import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { argsOf, listing, told } from '../../../__tests__/hypervisor/told.ts';
import { onLoan } from '../../../internal/application/lent.ts';

const context = background();
async function ending(asked: Promise<unknown>): Promise<string> {
    try {
        await asked;
        return 'up';
    } catch {
        return 'ended';
    }
}

const quietly = { errors: '', exit: 0, output: '' };

// value: a `tart` whose `run` of dev comes up only after so many lists, and ends once it is stopped, or by itself.
function slow(comesUp: number, options: { readonly stops: boolean }) {
    let lists = 0;
    let running = false;
    let asked = false;
    const over = Promise.withResolvers<Ran>();
    const [tart, runner] = told(async (command: Command) => {
        const args = command.args ?? [];
        if (args.join(' ') === listing.join(' ')) {
            lists += 1;
            running ||= asked && lists >= comesUp;
            const guest = { Name: 'dev', Running: running, Source: 'local' };
            return { ...quietly, output: JSON.stringify([guest]) };
        }
        if (args[0] === 'run') {
            asked = true;
            return await over.promise;
        }
        if (args[0] === 'stop' && options.stops) {
            running = false;
            asked = false;
            over.resolve(quietly);
        }
        return quietly;
    });
    return { end: over.resolve, runner, tart };
}

describe('quiet', () => {
    test('a boot cancelled before its guest came up is stopped once it does, then said quiet', async () => {
        // Given - a boot whose caller ends while `tart run` has listed nothing yet
        const { runner, tart } = slow(6, { stops: true });
        const [asked, cancel] = withCancel(context);
        const booting = ending(tart.boot(asked, 'dev', []));
        cancel();
        const ended = await booting;

        // When - the engine asks whether the guest is quiet
        const quiet = await tart.quiet(context, 'dev');

        // Then - the guest that came up after the cancel was stopped, once
        const stops = argsOf(runner).filter(([verb]) => verb === 'stop');
        expect([ended, quiet, stops.length]).toStrictEqual(['ended', true, 1]);
    });

    test('a run that ended by itself is quiet with no stop', async () => {
        // Given - a cancelled boot whose `tart run` then ends
        const { end, runner, tart } = slow(Number.POSITIVE_INFINITY, { stops: true });
        const [asked, cancel] = withCancel(context);
        const booting = ending(tart.boot(asked, 'dev', []));
        cancel();
        await booting;
        end(quietly);

        // When - the engine asks whether the guest is quiet
        const quiet = await tart.quiet(context, 'dev');

        // Then - it is, and nothing was stopped
        expect([quiet, argsOf(runner).some(([verb]) => verb === 'stop')]).toStrictEqual([
            true,
            false,
        ]);
    });

    test('a run that neither comes up nor ends, or a guest that ignores its stops, is never said quiet', async () => {
        // Given - one `tart run` that hangs, and one guest that runs through every stop
        const hung = slow(Number.POSITIVE_INFINITY, { stops: true });
        const deaf = slow(1, { stops: false });
        const [asked, cancel] = withCancel(context);
        const booting = ending(hung.tart.boot(asked, 'dev', []));
        cancel();
        await booting;
        await deaf.tart.boot(context, 'dev', []);

        // When - each is asked
        const said = [await hung.tart.quiet(context, 'dev'), await deaf.tart.quiet(context, 'dev')];

        // Then - the doubt stands for both
        expect(said).toStrictEqual([false, false]);
    });

    test('a guest is waited for until it is quiet with the turn of the act lent', async () => {
        // Given - a guest that is up, and an act that says when its turn is lent
        const { tart } = slow(1, { stops: true });
        await tart.boot(context, 'dev', []);
        const said: string[] = [];
        const acting = steppingOn(context, async (part) => {
            said.push('lent');
            const ended = await part();
            said.push('back');
            return ended;
        });

        // When - it is asked
        const quiet = await onLoan(tart).quiet?.(acting, 'dev');

        // Then - the turn was lent once around it all
        expect([quiet, said]).toStrictEqual([true, ['lent', 'back']]);
    });
});
