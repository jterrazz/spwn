import { interrupted } from '../../../../../engine/system/contract/errors.ts';
import type { Command, Ran } from '../../../../../engine/system/contract/local.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { code } from '../../../__tests__/environment/contract.ts';
import { told } from '../../../__tests__/hypervisor/told.ts';
import { over } from '../../../composition.ts';
import { full, halted, silent } from '../../../contract/modes.ts';
import { proved } from '../../../internal/domain/proof.ts';

const context = background();

// value: what `tart` 2.42.0 prints as it ends when macOS refuses one more macOS guest.
const beside = 'The number of VMs exceeds the system limit, other running VMs: theirs\n';

// value: what it prints when the agent of a running guest takes no command.
const agentless =
    'Failed to connect to the VM using its control socket: The operation couldn’t be completed. (GRPC.GRPCConnectionPoolError error 1.), is the Tart Guest Agent running?\n';

// value: a program that says nothing until its context ends it, as the door does.
async function silentUntilEnded({ signal }: Context): Promise<Ran> {
    const { promise, reject } = Promise.withResolvers<Ran>();
    signal.addEventListener('abort', () => {
        reject(interrupted.of('tart'));
    });
    return await promise;
}

// value: a `tart` whose guest is listed running as its run begins, and whose first run ends as `at` is asked, saying
// `beside`: from then on its guest is listed stopped, and an address waited for never comes, until it is run again, or
// turned on outside Spwn.
function refusedAt(at: string) {
    const ended = Promise.withResolvers<Ran>();
    let running = true;
    let refused = false;
    const [technology] = told((command: Command, asked: Context): Promise<Ran> | Ran => {
        const verb = command.args?.[0] ?? '';
        if (verb === at && !refused) {
            refused = true;
            running = false;
            ended.resolve({ errors: beside, exit: 1, output: '' });
        }
        if (verb === 'run') {
            running = true;
            return refused ? silentUntilEnded(asked) : ended.promise;
        }
        if (verb === 'ip') {
            return running
                ? { errors: '', exit: 0, output: '192.168.64.9\n' }
                : silentUntilEnded(asked);
        }
        if (verb === 'exec') {
            return { errors: 'VM "dev" is not running\n', exit: 1, output: '' };
        }
        const listed = JSON.stringify([{ Name: 'dev', Running: running, Source: 'local' }]);
        return { errors: '', exit: 0, output: listed };
    });
    const turned = (on: boolean): void => {
        running = on;
    };
    return { technology, turned };
}

const lockdown = {
    lock: async () => await Promise.reject(new Error('no address was ever dialed')),
};

describe('full', () => {
    test('a guest macOS refuses beside the two it runs is said so at once, its address waited for no more', async () => {
        // Given - a guest listed running, whose run ends refused while its address is waited for
        const { technology } = refusedAt('ip');

        // When - it is started from a lockdown
        const started = over(technology).start(context, 'dev', {
            lockdown,
            network: 'behind',
            shares: [],
        });
        const [ended] = await Promise.allSettled([started]);
        const said = ended.status === 'rejected' ? String(ended.reason) : '';

        // Then - the reason is the one macOS gave, and no guest of anybody else is named
        expect([await code(started), said.includes('theirs')]).toStrictEqual([full.code, false]);
    });

    test('a run on the network macOS refuses is said so by every later ask of its guest', async () => {
        // Given - a guest booted onto the network, whose run then ends refused
        const { technology } = refusedAt('ip');
        const proof = proved('dev', 1, { read: true });
        await technology.bridge(context, 'dev', { onto: 'en0', proof, shares: [] });

        // When - its address is asked twice, and a command once
        const asked = [
            await code(technology.address(context, 'dev', 'bridged', 120)),
            await code(technology.address(context, 'dev', 'behind', 5)),
            await code(technology.exec(context, 'dev', ['true'])),
        ];

        // Then - each says macOS refused it
        expect(asked).toStrictEqual([full.code, full.code, full.code]);
    });

    test('a refusal is forgotten once its guest runs, by Spwn or outside it', async () => {
        // Given - two guests macOS refused
        const [again, outside] = [refusedAt('ip'), refusedAt('ip')];
        const proof = proved('dev', 1, { read: true });
        const bridge = { onto: 'en0', proof, shares: [] };
        const refusals: string[] = [];
        for (const { technology } of [again, outside]) {
            await technology.bridge(context, 'dev', bridge);
            refusals.push(await code(technology.address(context, 'dev', 'bridged', 120)));
        }

        // When - one is started again then turned off, and the other is turned on outside Spwn
        await again.technology.bridge(context, 'dev', bridge);
        again.turned(false);
        outside.turned(true);

        // Then - the first is said off, never refused, and the address of the second is answered
        expect(refusals).toStrictEqual([full.code, full.code]);
        expect([
            await code(again.technology.exec(context, 'dev', ['true'])),
            await outside.technology.address(context, 'dev', 'bridged', 120),
        ]).toStrictEqual([halted.code, '192.168.64.9']);
    });

    test("a command the guest's agent never got is said silent, never answered as the command's own failure", async () => {
        // Given - a tart that reaches the guest and not its agent, and one whose command fails with words of its own
        const [mute] = told(() => ({ errors: agentless, exit: 1, output: '' }));
        const [own] = told(() => ({ errors: `sh: ${agentless}`, exit: 1, output: '' }));

        // When - each is asked one command
        const silenced = await code(mute.exec(context, 'dev', ['true']));
        const { exit } = await own.exec(context, 'dev', ['true']);

        // Then - the first says the agent is silent, the second is the command's answer
        expect([silenced, exit]).toStrictEqual([silent.code, 1]);
    });
});
