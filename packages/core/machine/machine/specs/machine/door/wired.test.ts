import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { once, wired } from '../../../__tests__/machine/door/wired.ts';
import { shippedOf } from '../../../__tests__/machine/guest.ts';
import { made } from '../../../__tests__/machine/owned.ts';
import { own } from '../../../composition.ts';

const ships = new Map([['linux', shippedOf('0.2.0')]]);

describe('wired', () => {
    test('a machine started gets its door, a restart opens another, and a delete shuts it at once', async () => {
        // Given - dev, started
        const { calls, creation, end, openings, typed } = await wired(ships);
        await typed('machines', 'start', 'dev');
        await once(() => openings.length === 1);
        await Bun.sleep(5);
        openings[0]?.call();
        const shown = await typed('machines', 'show', 'dev');

        // When - it is restarted, a program of it calls again, then it is deleted
        await typed('machines', 'restart', 'dev');
        await once(() => openings.length === 2);
        await Bun.sleep(5);
        openings[1]?.call();
        const before = calls.map(({ context }) => context.signal.aborted);
        await typed('machines', 'stop', 'dev');
        await typed('machines', 'delete', 'dev', '--confirm', 'dev');
        const after = calls.map(({ context }) => context.signal.aborted);

        // Then - each call is that very machine's, and each door ends with the machine it was of
        expect(calls.map(({ caller }) => caller)).toStrictEqual([
            { creation, id: 'dev' },
            { creation, id: 'dev' },
        ]);
        expect(shown).not.toContain('"door"');
        expect([before, after]).toStrictEqual([
            [true, false],
            [true, true],
        ]);
        end();
    });

    test('an engine that keeps no machine asks nothing of what runs them as its doors begin', async () => {
        // Given - a fleet with no machine, which notes each time its hypervisor is opened
        const opened: string[] = [];
        const fleet = own({
            clock: () => made,
            knows: async () => await Promise.resolve(true),
            open: async () => {
                opened.push('opened');
                return await Promise.resolve(fake(new Technology()));
            },
            shelf: inProcess(),
        });
        const [context, end] = withCancel(background());

        // When - its doors begin
        await fleet.engines.doors(context, () => undefined);

        // Then - the hypervisor was never opened
        expect(opened).toStrictEqual([]);
        end();
    });

    test('a machine this build ships no program for has no door, and is shown with why', async () => {
        // Given - a build with no program
        const { end, openings, typed } = await wired(new Map());

        // When - dev is started, then shown
        await typed('machines', 'start', 'dev');
        await Bun.sleep(20);
        const shown = await typed('machines', 'show', 'dev');
        await typed('machines', 'stop', 'dev');
        const stopped = await typed('machines', 'show', 'dev');

        // Then - why is said while it runs, and nothing was opened
        expect(shown).toContain('"door":"this build of Spwn has no program for it"');
        expect(stopped).not.toContain('"door"');
        expect(openings).toStrictEqual([]);
        end();
    });

    test('a socket the sshd of a machine forbids is shown with its setting, read there as root', async () => {
        // Given - dev, whose sshd refuses the socket and forbids it
        const sshd = 'allowstreamlocalforwarding no\n';
        const { end, typed } = await wired(ships, { refuses: 'Unable to bind', sshd });

        // When - it is started
        await typed('machines', 'start', 'dev');
        await Bun.sleep(20);
        const shown = await typed('machines', 'show', 'dev');

        // Then - the setting is named
        expect(shown).toContain('the SSH server of the machine forbids it');
        end();
    });

    test('another disk under the name of a machine gets no door', async () => {
        // Given - dev, whose disk was made at another instant than its record keeps
        const { disk, end, openings, typed } = await wired(ships);
        disk.born = '6';

        // When - it is started
        await typed('machines', 'start', 'dev');
        await Bun.sleep(20);
        const shown = await typed('machines', 'show', 'dev');

        // Then - nothing is opened in it
        expect(shown).toContain('"door":"its disk is not proved to be the one Spwn made"');
        expect(openings).toStrictEqual([]);
        end();
    });
});
