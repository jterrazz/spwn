import { steppingOn } from '../../../../../kernel/call/stepping.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { cleaned, fresh } from '../../../__tests__/machine/copying.ts';
import { shippedOf } from '../../../__tests__/machine/guest.ts';
import { Host } from '../../../__tests__/machine/host.adapter.ts';
import { deviceLine, KeyedGuest, lined, started } from '../../../__tests__/machine/keyed.ts';
import { over } from '../../../composition.ts';
import { Moves } from '../../../internal/application/moves.ts';
import type { Machine } from '../../../internal/domain/machine.ts';
import { reachOnLoan } from '../../../internal/infrastructure/own/lent.ts';

afterAll(cleaned);

const full = 'machine.two-macs: three: one and two run';

// value: a host of three machines running macOS, `one` that runs, `two` as told and `three` stopped, which says those
// that move, and holds its first reading once `two` stopped, where the proof asks it to.
class Macs extends Host {
    readonly moves = new Moves();
    #hold: (() => Promise<void>) | undefined;
    #stopped = false;

    constructor(two: 'running' | 'stopped', hold?: () => Promise<void>) {
        super(
            { name: 'one', state: 'running', system: 'macos' },
            { name: 'two', state: two, system: 'macos' },
            { name: 'three', state: 'stopped', system: 'macos' },
        );
        this.#hold = hold;
    }

    override async machines(): Promise<readonly Machine[]> {
        const hold = this.#stopped ? this.#hold : undefined;
        if (hold !== undefined) {
            this.#hold = undefined;
            await hold();
        }
        return await super.machines();
    }

    override async stop(context: Context, id: string): Promise<void> {
        await super.stop(context, id);
        this.#stopped = true;
    }
}

// value: a wait the proof opens, and whether it was reached.
function gate(): {
    readonly open: () => void;
    readonly pass: () => Promise<void>;
    readonly reached: Promise<undefined>;
} {
    const goes = Promise.withResolvers<undefined>();
    const reached = Promise.withResolvers<undefined>();
    return {
        open: () => {
            goes.resolve(undefined);
        },
        pass: async () => {
            reached.resolve(undefined);
            await goes.promise;
        },
        reached: reached.promise,
    };
}

function asking(
    host: Host,
    context = background(),
): (...words: readonly string[]) => Promise<string> {
    const program = new Program({ calls: over(host, []).calls, name: 'spwn' });
    return async (...words) => {
        const [exit, , said] = await program.told(context, ['machines', ...words]);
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

    test('a macOS restarted keeps its place between its stop and its start, so none started meanwhile leaves it off', async () => {
        // Given - one macOS that runs, and a second restarted, stopped and not starting yet
        const held = gate();
        const host = new Macs('running', held.pass);
        const ask = asking(host);
        const acting = ask('restart', 'two', '--yes');
        await held.reached;

        // When - the third is started meanwhile
        const during = await ask('start', 'three');
        held.open();
        const ended = await acting;
        const after = await host.machines();

        // Then - it was refused, the second runs, and its place is held by its running alone
        expect([during, ended, host.moves.has('two')]).toStrictEqual([full, 'done', false]);
        expect(after.map((one) => one.state)).toStrictEqual(['running', 'stopped', 'running']);
    });

    test('a macOS started holds its place as its act lends the turn, so none started meanwhile leaves it off', async () => {
        // Given - one macOS that runs, and a second whose act lent the turn and boots nothing yet
        const held = gate();
        const host = new Macs('stopped');
        const lending = steppingOn(background(), async (part) => {
            await held.pass();
            return await part();
        });
        const acting = asking(host, lending)('start', 'two');
        await held.reached;

        // When - the third is started meanwhile
        const during = await asking(host)('start', 'three');
        held.open();
        const ended = await acting;
        const after = await host.machines();

        // Then - it was refused, the second runs, and its place is held by its running alone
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

    test('a start then a copy dial their guest, and run every command over that login, with the turn lent', async () => {
        // Given - an act that says whether its turn is lent, and a machine of this Mac with its device key
        let away = false;
        const inside = new KeyedGuest();
        inside.asked = steppingOn(background(), async (part) => {
            away = true;
            try {
                return await part();
            } finally {
                away = false;
            }
        });
        const [files, path] = await fresh();
        inside.home = { account: path, files, path };
        inside.next = ['machines', 'cp', 'dev:/etc/hostname', `${path}/hostname`];
        const heard: string[] = [];
        inside.heard = (what) => {
            heard.push(`${what} ${away ? 'lent' : 'held'}`);
        };
        const programs = new Map([['linux', shippedOf('0.2.0')]]);

        // When - it is started, then a file of it is copied
        const { dialed, running } = await started(
            'linux',
            inside,
            lined(deviceLine()[0]),
            programs,
        );

        // Then - it runs, and neither a dial nor a command held the turn
        expect([running, dialed, [...new Set(heard)].toSorted()]).toStrictEqual([
            true,
            2,
            ['command lent', 'dial lent'],
        ]);
    });
});
