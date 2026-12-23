import { background } from '../../../../../kernel/confirmation/context.ts';
import { store } from '../../../composition.ts';
import { granted, holds, leftOf, revoke, secret } from '../__setup__/approved.ts';
import { asked, handed, list, must, restart, typed } from '../__setup__/mac.ts';

const context = background();
const decoder = new TextDecoder();
const clear = decoder.decode(typed);

describe('copies', () => {
    test('its folder is made as root before the value goes, and a machine that refuses it holds nothing and says so', async () => {
        // Given - a machine approved, then another whose root refuses
        const mac = await granted();
        const words = mac.guests.asked.map((one) => one.join(' '));
        mac.guests.rootless = true;

        // When - the other is approved
        const answer = await must(mac, 'vault.grant', { secret, to: 'web' });

        // Then - one fixed step ran as root, between the look and the value, with nothing of the secret in it
        const step = 'build /usr/bin/install -d -m 0700 -o admin -g admin /run/spwn-next';
        expect([words.length, words.indexOf(step)]).toStrictEqual([3, 1]);
        expect(mac.guests.holds.has(`web/${secret}`)).toBe(false);
        expect(JSON.stringify(answer)).toContain('web does not hold the value yet');
        expect(JSON.stringify(answer)).toContain(
            '/run/spwn-next is not a folder of its user alone',
        );
    });

    test('what the list says of a copy is read on the machine each time, never taken from the approval, and no value is opened', async () => {
        // Given - build handed the value, and each thing that may become of it
        const mac = await granted();
        const became: readonly (() => void)[] = [
            () => undefined,
            () => {
                mac.guests.holds.clear();
            },
            () => {
                mac.guests.status = 74;
            },
            () => {
                mac.guests.failing = new Error(clear);
            },
            () => {
                mac.guests.failing = undefined;
                mac.guests.status = 0;
                mac.guests.unproved.add('build');
            },
            () => {
                mac.guests.off.add('build');
            },
        ];
        mac.keychain.open = async () => await Promise.reject(new Error('opened'));

        // When - it is listed after each
        const said: unknown[] = [];
        for (const become of became) {
            become();
            const { secrets } = await list(mac);
            said.push(...(secrets[0]?.copies ?? []).map((one) => one.copy));
        }

        // Then - only a file read there is said to be there
        expect(said).toStrictEqual([
            'in its memory now',
            'gone, handed again at its next start',
            'not read',
            'not read',
            'not read',
            'none while it is stopped, handed at its next start',
        ]);
    });

    test('an approval of an older build beside a new one, on one machine, hands the new one alone', async () => {
        // Given - build approved for one secret now, and for another by a build that handed no value
        const mac = await granted();
        await must(mac, 'vault.add', { name: 'older' });
        const rows = await mac.shelf.list(context, store.name);
        const book = rows.map((row) => decoder.decode(row.document)).join('');
        const planted = book.replace('"granted":[]', '"granted":["build@20261130T000000Z"]');
        mac.shelf.plant(store.name, 'book', new TextEncoder().encode(planted));

        // When - it starts again
        const got = await handed(mac, 'build', secret);

        // Then - the older approval, of the very machine that stands there, handed nothing
        expect([planted === book, got, [...mac.guests.holds.keys()]]).toStrictEqual([
            false,
            typed,
            [`build/${secret}`],
        ]);
    });

    test('an engine that ends while the copy is deleted leaves the approval in the book, so a second revocation deletes it', async () => {
        // Given - an engine that ends as the machine is asked, and never hears its answer
        const mac = await granted();
        const run = mac.guests.run.bind(mac.guests);
        const reached = Promise.withResolvers<undefined>();
        mac.guests.run = async () => {
            reached.resolve(undefined);
            return await Promise.withResolvers<number>().promise;
        };
        void asked(mac, 'vault.revoke', revoke);
        await reached.promise;
        mac.guests.run = run;

        // When - the next engine is asked again
        const next = restart(mac);
        const { secrets } = await list(next);
        const second = await asked(next, 'vault.revoke', revoke);

        // Then - it still knew who held it, and the copy went
        expect([secrets[0]?.granted, second.error, holds(next)]).toStrictEqual([
            ['build'],
            undefined,
            undefined,
        ]);
    });

    test('a revocation runs nothing in a machine made again under the id, nor in a guest Spwn cannot prove', async () => {
        // Given - two machines that hold the value, one made again, one another guest took the place of
        const mac = await granted();
        await must(mac, 'vault.grant', { secret, to: 'web' });
        mac.made.set('build', '20261201T000000Z');
        mac.guests.unproved.add('web');
        const words = mac.guests.asked.length;

        // When - both are revoked
        const again = await must(mac, 'vault.revoke', revoke);
        const other = await must(mac, 'vault.revoke', { from: 'web', secret });

        // Then - neither was asked anything, and the one that may still hold it is named
        expect(mac.guests.asked).toHaveLength(words);
        expect([again, other].map((one) => leftOf(mac, 'vault.revoke', one) !== '')).toStrictEqual([
            false,
            true,
        ]);
    });

    test('a machine is given ten seconds at most for each command, so a silent one holds no start', async () => {
        // Given - a whole life of a secret
        const mac = await granted();
        await handed(mac, 'build', secret);
        await list(mac);
        await must(mac, 'vault.revoke', revoke);

        // Then - every command had its bound
        expect(mac.guests.given.length).toBeGreaterThan(6);
        expect(mac.guests.given.filter((one) => one === undefined || one > 10_000)).toStrictEqual(
            [],
        );
    });
});
