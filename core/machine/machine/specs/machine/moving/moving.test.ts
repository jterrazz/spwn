import { steppingOn } from '../../../../../kernel/call/stepping.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { over } from '../../../composition.ts';
import { Moves } from '../../../internal/application/moves.ts';
import { reachOnLoan } from '../../../internal/infrastructure/own/lent.ts';
import { Host } from '../__setup__/host.adapter.ts';

const full = 'machine.two-macs: three: one and two run';

// value: a host of three machines running macOS, `one` that runs, `two` as told and `three` stopped, which says those
// that move, and holds the start of `two` where the proof asks it to.
class Macs extends Host {
    readonly moves = new Moves();
    readonly #until: Promise<unknown> | undefined;
    readonly #reached: (() => void) | undefined;

    constructor(two: 'running' | 'stopped', until?: Promise<unknown>, reached?: () => void) {
        super(
            { name: 'one', state: 'running', system: 'macos' },
            { name: 'two', state: two, system: 'macos' },
            { name: 'three', state: 'stopped', system: 'macos' },
        );
        this.#until = until;
        this.#reached = reached;
    }

    override async start(context: Context, id: string): Promise<void> {
        if (id === 'two') {
            this.#reached?.();
            await this.#until;
        }
        await super.start(context, id);
    }
}

function asking(host: Host): (...words: readonly string[]) => Promise<string> {
    const program = new Program({ calls: over(host, []).calls, name: 'spwn' });
    return async (...words) => {
        const [exit, , said] = await program.told(background(), ['machines', ...words]);
        return exit === 0 ? 'done' : said;
    };
}

// invariant: this Mac runs two macOS at most, and a machine that starts holds its place before it runs, since a start
// lends the engine's turn while its guest boots.
describe('moving', () => {
    test.each([
        ['a start', ['start', 'three']],
        ['a restart', ['restart', 'three', '--yes']],
        ['the plan of a restart', ['restart', 'three', '--plan']],
    ])('%s of a third macOS is refused while a second one starts', async (_name, words) => {
        // Given - one macOS that runs, and a second one not running yet
        const host = new Macs('stopped');
        const ask = asking(host);
        const up = host.moves.begin('two');

        // When - the third is asked meanwhile, then once the second gave its place up
        const during = await ask(...words);
        up();
        const after = await ask(...words);

        // Then - it was refused as beside two that run, and only then
        expect([during, after]).toStrictEqual([full, 'done']);
    });

    test('a macOS restarted keeps its place from its stop to its start, so none started meanwhile leaves it off', async () => {
        // Given - two macOS that run, the second restarted and held between its stop and its start
        const held = Promise.withResolvers<undefined>();
        const reached = Promise.withResolvers<undefined>();
        const host = new Macs('running', held.promise, () => {
            reached.resolve(undefined);
        });
        const ask = asking(host);
        const restarting = ask('restart', 'two', '--yes');
        await reached.promise;

        // When - the third is started meanwhile
        const during = await ask('start', 'three');
        held.resolve(undefined);

        const ended = await restarting;
        const after = await host.machines();

        // Then - it was refused, the second runs again, and its place is held by its running alone
        expect([during, ended, host.moves.has('two')]).toStrictEqual([full, 'done', false]);
        expect(after.map((one) => one.state)).toStrictEqual(['running', 'stopped', 'running']);
    });

    test('a guest is dialed, and runs each command, with the turn of the act lent', async () => {
        // Given - an act that says when its turn is lent, and a guest that says what it was asked
        const said: string[] = [];
        const context = steppingOn(background(), async (part) => {
            said.push('lent');
            const ended = await part();
            said.push('back');
            return ended;
        });
        const reach = reachOnLoan(async () => {
            said.push('dial');
            return await Promise.resolve({
                close: async () => {
                    await Promise.resolve();
                },
                run: async (_context, words) => {
                    said.push(words.join(' '));
                    return await Promise.resolve({ errors: '', exit: 0, output: new Uint8Array() });
                },
            });
        });

        // When - it is dialed, then asked a command
        const shell = await reach(context, '192.0.2.1', 'SHA256:a');
        await shell.run(context, ['uptime']);

        // Then - neither held the turn
        expect(said).toStrictEqual(['lent', 'dial', 'back', 'lent', 'uptime', 'back']);
    });
});
