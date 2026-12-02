import { serveRoot } from '../../../composition.ts';
import { interrupted } from '../../../contract/errors.ts';
import type { Ending } from '../../../contract/root.ts';
import { code, lines } from '../../__setup__/recorded.ts';
import { collected, context, host, pipe, text } from '../__setup__/plan.ts';

const plan = '{"askpass":"/opt/spwn/ask","steps":[{"does":"install git","run":["apt-get","install","git"]}]}\n';

// value: the child of a plan handed its plan, then ended by the signal given, and what it threw and ran.
async function signalled(signal: Ending): Promise<{ readonly ran: readonly string[]; readonly told: string }> {
    const { mac } = host(0, 0);
    const toChild = pipe();
    const { promise, resolve } = Promise.withResolvers<Ending>();
    const ended = code(async () => await serveRoot(context, mac, toChild.reader, collected().writer, promise));
    await toChild.writer.write(new TextEncoder().encode(plan));
    resolve(signal);
    const told = await ended;
    await toChild.writer.close();
    return { ran: lines(mac.asked()), told };
}

describe('child', () => {
    test('testTheChildRunsOnlyTheStepsOfItsPlan', async () => {
        // Given - a plan of one admin step, then a command it does not name, then its step
        const { mac } = host(0, 0);
        const written = `${plan}{"run":["rm","-rf","/"]}\n{"run":["apt-get","install","git"]}\n`;
        const answered = collected();

        // When - the child reads them to their end
        await serveRoot(context, mac, text(written), answered.writer, undefined);

        // Then - it gave the rights, refused the other command, ran its step, and gave the rights back
        expect(answered.said()).toBe('{}\n{"refused":true}\n{"output":"done"}\n');
        const ran = lines(mac.asked());
        expect([ran.length, ran[1], ran[2]]).toStrictEqual([
            3,
            '/usr/bin/sudo -n -- apt-get install git',
            '/usr/bin/sudo -k',
        ]);
    });

    test('testASignalGivesTheRightsBackBeforeTheChildExits: an interrupt', async () => {
        // Given - the child of a plan that holds the rights
        // When - it is interrupted
        const { ran, told } = await signalled('SIGINT');

        // Then - it says so, and gave the rights back
        expect([told, ran.includes('/usr/bin/sudo -k')]).toStrictEqual([interrupted.code, true]);
    });

    test('testASignalGivesTheRightsBackBeforeTheChildExits: a termination', async () => {
        // Given - the child of a plan that holds the rights
        // When - it is terminated
        const { ran, told } = await signalled('SIGTERM');

        // Then - it says so, and gave the rights back
        expect([told, ran.includes('/usr/bin/sudo -k')]).toStrictEqual([interrupted.code, true]);
    });

    test('testASignalGivesTheRightsBackBeforeTheChildExits: the hang-up of the terminal it was started from', async () => {
        // Given - the child of a plan that holds the rights
        // When - the terminal it was started from hangs up
        const { ran, told } = await signalled('SIGHUP');

        // Then - it says so, and gave the rights back
        expect([told, ran.includes('/usr/bin/sudo -k')]).toStrictEqual([interrupted.code, true]);
    });
});
