import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { sameDisk } from '../../../../hypervisor/contract/same.ts';
import { once, wired } from '../../../__tests__/machine/door/wired.ts';
import { shippedOf } from '../../../__tests__/machine/guest.ts';
import { made } from '../../../__tests__/machine/owned.ts';
import { own } from '../../../composition.ts';
import { doorable } from '../../../internal/infrastructure/own/doored.ts';
import { LateError } from '../../../internal/infrastructure/own/late.ts';
import type { Locking } from '../../../internal/infrastructure/own/lockdown.ts';
import { answering } from '../../../internal/infrastructure/own/mending.ts';
import { store } from '../../../internal/infrastructure/own/record.ts';
import { Window } from '../../../internal/infrastructure/own/window.ts';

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

    test('each connection of a door is dialed as one from its first byte, that of a start as a command', async () => {
        // Given - dev, whose start dials it for its steps
        const { brought, end, openings, typed } = await wired(ships);

        // When - it is started, and its door opens
        await typed('machines', 'start', 'dev');
        await once(() => openings.length === 1);

        // Then - what was dialed once it ran is a door's, its program's included, kept by its name, and a command is a command's
        const first = brought.indexOf('dev door');
        expect(first).toBeGreaterThan(0);
        expect([new Set(brought.slice(0, first)), new Set(brought.slice(first))]).toStrictEqual([
            new Set(['dev command']),
            new Set(['dev door']),
        ]);
        end();
    });

    test('a machine late to answer, dialed by the key of this Mac, is dialed by its name', async () => {
        // Given - dev, pinned, whose agent never answered in its boot, and a dial that notes whose it is
        const logins: unknown[] = [];
        const refused = new Error('no answer');
        const host: Locking = {
            boot: 1,
            keys: {
                install: async () => await Promise.resolve([]),
                prove: async () => {
                    await Promise.resolve();
                },
            },
            made: async () => await Promise.resolve(true),
            onNetwork: new Window(0),
            pin: async () => await Promise.resolve(''),
            pinned: async () => await Promise.resolve('SHA256:dev'),
            reach: async (_context, _address, print, login) => {
                logins.push([print, login]);
                return await Promise.reject(refused);
            },
            root: undefined,
        };
        const at = { address: '192.168.64.7', guest: 'dev', made: true };

        // When - its lockdown goes on
        const why = await answering(
            background(),
            host,
            at,
            async () => await Promise.reject(new LateError('it did not finish starting')),
        ).catch((error: unknown) => error);

        // Then - what the connection crosses is kept under dev, and it is late as it was
        expect(logins).toStrictEqual([['SHA256:dev', { machine: 'dev' }]]);
        expect(LateError.in(why)).toBeDefined();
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

    test('a machine that is off has no door, and one with no room for its program says so', async () => {
        // Given - dev, off, whose disk then has no room left for the program of this build
        const { end, guest, openings, typed } = await wired(ships);
        await Bun.sleep(20);
        const off = openings.length;
        guest.refuses = 'cat: write error: No space left on device\n';

        // When - it is started
        await typed('machines', 'start', 'dev');
        await Bun.sleep(20);
        const shown = await typed('machines', 'show', 'dev');

        // Then - nothing is opened, off or on, and why is said
        expect([off, openings]).toStrictEqual([0, []]);
        expect(shown).toContain('"door":"its disk is full, so it has not got the program');
        end();
    });

    test('a machine whose connection is cut as its program is summed gets its door by itself', async () => {
        // Given - dev, with the program of this build, whose connection is cut the second time it sums it
        const current = new Map([['linux', shippedOf('0.1.0')]]);
        const { end, guest, openings, typed } = await wired(current);
        const run = guest.run.bind(guest);
        let sums = 0;
        guest.run = async (context, words, input) => {
            sums += words[0] === 'sha256sum' ? 1 : 0;
            if (words[0] === 'sha256sum' && sums === 2) {
                throw new Error('the connection closed before the command said it ended');
            }
            return await run(context, words, input);
        };

        // When - it is started, and what it says is read before the first wait passes
        await typed('machines', 'start', 'dev');
        await Bun.sleep(50);
        const shown = await typed('machines', 'show', 'dev');
        await Bun.sleep(1200);

        // Then - why was said, then its door opened
        expect(shown).toContain('the connection closed before the command said it ended');
        expect(openings).toHaveLength(1);
        end();
    });

    test('a running machine with no pinned key gets no door from the next engine', async () => {
        // Given - dev, running, whose record lost the key of its sshd
        const { another, shelf, typed } = await wired(ships);
        await typed('machines', 'start', 'dev');
        const [kept] = await shelf.get(background(), store.name, 'dev');
        const unpinned = new TextDecoder().decode(kept).replace(/"host_key":"[^"]*",?/u, '');
        shelf.plant(store.name, 'dev', new TextEncoder().encode(unpinned));

        // When - another engine opens
        const { end, openings, typed: asked } = await another();
        await Bun.sleep(20);
        const shown = await asked('machines', 'show', 'dev');

        // Then - it is never dialed for a door
        expect(shown).toContain('"door":"no key of its SSH server is pinned"');
        expect(openings).toStrictEqual([]);
        end();
    });

    test('only a machine made whole may have a door, and its record alone says what bars it', () => {
        // Given - the record of a machine, one with no identity, no program and no pinned key, then a build guest, one of an unread system and one still being made
        const whole = {
            guest: 'disk',
            host_key: 'ssh-ed25519 A',
            id: 'dev',
            image: 'base',
            made: '2027-01-01T00:00:00Z',
            name: 'dev',
            system: 'linux',
        };

        // When - each is asked for
        const ways = {
            programs: ships,
            reach: async () => await Promise.reject(new Error('never dialed')),
        };
        const may = doorable(
            [
                whole,
                { ...whole, guest: '' },
                { ...whole, system: 'darwin' },
                { ...whole, host_key: '' },
                { ...whole, image: 'base@sha256:0' },
                { ...whole, system: 'unread' },
                { ...whole, operation: 'token' },
            ],
            ways,
        );

        // Then - the first four, by creation and disk, each but the first with why no door ever opens in it
        const one = { creation: 'dev@20270101T000000Z', disk: 'disk', id: 'dev', system: 'linux' };
        expect(may).toStrictEqual([
            { ...one, barred: undefined },
            { ...one, barred: 'Spwn cannot prove it made it', disk: '' },
            { ...one, barred: 'this build of Spwn has no program for it', system: 'darwin' },
            { ...one, barred: 'no key of its SSH server is pinned' },
        ]);
        expect(doorable([whole], { programs: ships })).toStrictEqual([
            { ...one, barred: 'this engine opens no door' },
        ]);
    });

    test('a disk is proved by the instant it was made, never without one', () => {
        // Given - the identity a record keeps, and the one read now, whole, then with no instant
        const kept = 'mark/1/2/3/4/5';

        // When - each is compared
        const proved = [kept, 'mark/1/2/3/4/6', 'mark/1/2/3/4'].map((live) => sameDisk(kept, live));

        // Then - only the very disk is the one
        expect([...proved, sameDisk('mark/1/2/3/4', 'mark/1/2/3/4')]).toStrictEqual([
            true,
            false,
            false,
            false,
        ]);
    });

    test('a machine that does not run is asked nothing by the next engine', async () => {
        // Given - dev, never started
        const { another, disk } = await wired(ships);
        const before = disk.asked;

        // When - another engine opens
        const { end, openings } = await another();
        await Bun.sleep(20);

        // Then - its disk is not read, and nothing is opened
        expect(disk.asked).toBe(before);
        expect(openings).toStrictEqual([]);
        end();
    });

    test('a disk that cannot be read is never said to be another', async () => {
        // Given - dev, whose disk tells nothing for now
        const { disk, end, openings, typed } = await wired(ships);
        disk.born = '';

        // When - it is started
        await typed('machines', 'start', 'dev');
        await Bun.sleep(20);
        const shown = await typed('machines', 'show', 'dev');

        // Then - why is said as it is, and nothing is opened in it
        expect(shown).toContain('"door":"its disk could not be read"');
        expect(openings).toStrictEqual([]);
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
