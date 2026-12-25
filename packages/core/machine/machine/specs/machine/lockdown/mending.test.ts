import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { another, code, owned, pinned, printed } from '../../../__tests__/machine/owned.ts';
import { unlocked, unready } from '../../../contract/modes.ts';
import type { Order } from '../../../internal/domain/machine.ts';
import { closed } from '../../../internal/infrastructure/own/closing.ts';
import type { Host } from '../../../internal/infrastructure/own/host.ts';
import { fingerprint } from '../../../internal/infrastructure/own/lockdown.ts';
import { written } from '../../../internal/infrastructure/own/record.ts';

const context = background();

const order: Order = {
    ephemeral: false,
    image: 'macos',
    mounts: [],
    id: 'mac-1',
    name: 'mac-1',
    network: 'nat',
    size: { cpus: 0, disk: 0, memory: 0 },
};

const closing = ['as-root', closed.command.program, ...(closed.command.args ?? [])].join(' ');

// value: a machine whose agent lives in its automatic session: `session` says whether that opens at a boot, `byKey` what
// the closing answers this Mac's key, and `ran` each command by its way in.
type Cut = {
    readonly host: Host;
    readonly ran: string[];
    session: boolean;
    readonly technology: Technology;
};

function machine(byKey: string, exit = 0, others: Readonly<Record<string, number>> = {}): Cut {
    const technology = new Technology({ disk: 256, name: 'macos' })
        .mac('macos')
        .leases('mac-1', 'behind', '192.168.64.5');
    const host = owned(technology, inProcess());
    const one: Cut = { host, ran: [], session: true, technology };
    technology.inside = async (_name, command) => {
        if (!one.session) {
            return await Promise.resolve({ errors: 'no agent', exit: 1, output: '' });
        }
        const line = command.join(' ');
        one.ran.push(line === closing ? 'closing' : 'agent');
        return { exit: 0, output: line.includes('/bin/cat') ? `${printed}\n` : '' };
    };
    host.locks = async () => await Promise.resolve(true);
    host.keys = { install: async () => await Promise.resolve([]), prove: async () => {} };
    host.reach = async (_context, address, print) =>
        await Promise.resolve({
            close: async () => {},
            run: async (_asked, words) => {
                const line = words.join(' ');
                one.ran.push(
                    `${address} ${print === fingerprint(pinned) ? 'pinned' : print}: ${line === closing ? 'closing' : line}`,
                );
                if (line.includes('shutdown')) {
                    one.session = true;
                    throw new Error('the connection closed');
                }
                const output = new TextEncoder().encode(line === closing ? byKey : '');
                return await Promise.resolve({
                    errors: '',
                    exit:
                        line === closing
                            ? exit
                            : (others[
                                  Object.keys(others).find((part) => line.includes(part)) ?? ''
                              ] ?? 0),
                    output,
                });
            },
        });
    return one;
}

describe('mending', () => {
    test('a machine cut between its new password and its session is ended by the key of this Mac, restarted from inside, and starts', async () => {
        // Given - a machine started once, then left with a session that does not open
        const one = machine('session\nuntold\n');
        await one.host.create(context, order);
        await one.host.start(context, 'mac-1');
        await one.host.stop(context, 'mac-1');
        one.session = false;
        one.ran.length = 0;

        // When - it is started
        const started = await code(one.host.start(context, 'mac-1'));

        // Then - closed by the key under the pin, restarted, then locked down over its agent as ever
        const steps = one.ran.filter((line) => /closing$|shutdown|^agent/u.test(line));
        expect([started, steps.slice(0, 3), one.ran.includes('closing')]).toStrictEqual([
            '',
            [
                '192.168.64.5 pinned: closing',
                '192.168.64.5 pinned: as-root /sbin/shutdown -r now',
                'agent',
            ],
            true,
        ]);
    });

    test('a machine whose password was changed another way, so its session opens no more, stays up, closed by the key, and its owner is told', async () => {
        // Given - a machine started once, whose closing has nothing to hand its session, which does not open
        const one = machine('');
        await one.host.create(context, order);
        await one.host.start(context, 'mac-1');
        await one.host.stop(context, 'mac-1');
        one.session = false;
        one.ran.length = 0;

        // When - it is started, its answer read, then started again once its session opens
        const started = await code(one.host.start(context, 'mac-1'));
        const [where, by] = [one.technology.where('mac-1'), [...one.ran]];
        const said = one.host.told('mac-1') ?? '';
        await one.host.stop(context, 'mac-1');
        one.session = true;
        const then = [await code(one.host.start(context, 'mac-1')), one.host.told('mac-1')];

        // Then - it runs, asked by the key alone, marked, never restarted; the owner is told how, until it is mended
        expect([
            started,
            where,
            by.every((line) => line.startsWith('192.168.64.5 pinned: ')),
            by.filter((line) => line.endsWith('closing')).length,
            by.some((line) => line.includes('/usr/bin/touch /var/db/spwn/locked')),
            by.some((line) => line.includes('shutdown')),
            said.includes('sudo /var/db/spwn/password'),
            then,
        ]).toStrictEqual(['', 'behind', true, 1, true, false, true, ['', undefined]]);
    });

    test('a machine that is closed and only slow stays up, and nothing is said of a password', async () => {
        // Given - a machine started once, whose agent is late and which reads nothing wrong of its session
        const one = machine('', 0, { '/dev/console': 3 });
        await one.host.create(context, order);
        await one.host.start(context, 'mac-1');
        await one.host.stop(context, 'mac-1');
        one.session = false;

        // When - it is started
        const started = await code(one.host.start(context, 'mac-1'));

        // Then - it runs, and its owner is told what is known alone
        const said = one.host.told('mac-1') ?? '';
        expect([
            started,
            said.includes('did not answer within its boot'),
            said.includes('password'),
        ]).toStrictEqual(['', true, false]);
    });

    test('a machine whose marker is not read by the key is stopped, and leaves no word that it runs', async () => {
        // Given - a machine started once, whose agent answers nothing and whose marker is not read back
        const one = machine('', 0, { '/bin/test -f /var/db/spwn/locked': 1 });
        await one.host.create(context, order);
        await one.host.start(context, 'mac-1');
        await one.host.stop(context, 'mac-1');
        one.session = false;

        // When - it is started
        const started = await code(one.host.start(context, 'mac-1'));

        // Then - unlocked, stopped, nothing to tell
        expect([
            started,
            one.technology.where('mac-1'),
            one.host.told('mac-1'),
            one.ran.some((line) => line.includes('/dev/console')),
        ]).toStrictEqual([unlocked.code, '', undefined, false]);
    });

    test('a machine the key finds open is said not locked down, never slow, and is stopped', async () => {
        // Given - a machine started once, whose agent answers nothing and whose closing says the public password opens it
        const one = machine('', 3);
        await one.host.create(context, order);
        await one.host.start(context, 'mac-1');
        await one.host.stop(context, 'mac-1');
        one.session = false;

        // When - it is started
        const started = await code(one.host.start(context, 'mac-1'));

        // Then - unlocked and stopped
        expect([started, one.technology.where('mac-1')]).toStrictEqual([unlocked.code, '']);
    });

    test('a machine that answers neither its agent nor the key is only slow', async () => {
        // Given - a machine started once, whose boot answers nothing
        const one = machine('');
        await one.host.create(context, order);
        await one.host.start(context, 'mac-1');
        await one.host.stop(context, 'mac-1');
        one.session = false;
        one.host.reach = async () => await Promise.reject(new Error('refused'));

        // When - it is started
        const started = await code(one.host.start(context, 'mac-1'));

        // Then - not ready, stopped, nothing said of its lockdown
        expect([started, one.technology.where('mac-1')]).toStrictEqual([unready.code, '']);
    });

    test('a machine that prints another host key than the one pinned is refused at once, and never dialed', async () => {
        // Given - a machine whose record pins another key than the one its agent prints
        const one = machine('');
        await one.host.create(context, order);
        await one.host.book.amend(context, 'mac-1', (kept) =>
            written({
                ...(kept ?? { id: '', image: '', made: '', name: '', system: '' }),
                host_key: another,
            }),
        );

        // When - it is started
        const started = await code(one.host.start(context, 'mac-1'));

        // Then - unlocked, its agent asked once, nothing over the network
        expect([started, one.ran]).toStrictEqual([unlocked.code, ['agent']]);
    });

    test('a machine never pinned is never dialed', async () => {
        // Given - a new machine whose agent answers nothing
        const one = machine('session\n');
        one.session = false;
        await one.host.create(context, order);

        // When - it is started
        const started = await code(one.host.start(context, 'mac-1'));

        // Then - not ready, with nothing asked over the network
        expect([started, one.ran]).toStrictEqual([unready.code, []]);
    });
});
