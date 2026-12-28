import { steppingOn } from '../../../../../kernel/call/stepping.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { grant, granted, holds, kept, secret } from '../../../__tests__/vault/approved.ts';
import { ask, must, typed } from '../../../__tests__/vault/mac.ts';

const context = background();
const here = given(context);

async function done(asked: Promise<unknown>): Promise<string> {
    await asked;
    return 'done';
}

// invariant: what the vault does with one machine keeps no other machine waiting.
describe('waiting', () => {
    test('a start waits for the guest of no other machine: not for the change that asks it, nor for its own hand-over', async () => {
        // Given - build and web approved, and web a guest that answers nothing yet
        const mac = await granted();
        await must(mac, 'vault.add', { name: 'other' });
        await must(mac, 'vault.grant', { secret, to: 'web' });
        mac.guests.forget('build');
        mac.guests.forget('web');
        const answers = Promise.withResolvers<undefined>();
        const run = mac.guests.run.bind(mac.guests);
        const reached = { now: Promise.withResolvers<undefined>() };
        mac.guests.run = async (own, machine, command, input) => {
            if (machine === 'web') {
                reached.now.resolve(undefined);
                await answers.promise;
            }
            return await run(own, machine, command, input);
        };

        // When - web starts and build beside it, then web is handed another secret and build starts again
        const starting = mac.vault.started(context, 'web');
        await reached.now.promise;
        const beside = await mac.vault.started(context, 'build');
        const first = holds(mac);
        mac.guests.forget('build');
        reached.now = Promise.withResolvers();
        const changing = must(mac, 'vault.grant', { secret: 'other', to: 'web' });
        await Bun.sleep(5);
        const told = await mac.vault.started(context, 'build');
        answers.resolve(undefined);
        await Promise.all([starting, changing]);
        await mac.vault.unnamed(context, 'nobody@20261130T000000Z');

        // Then - build was handed its value beside web, was told the change it is behind, and holds it after
        expect([beside, first, told]).toStrictEqual([
            undefined,
            typed,
            'a change of the vault waits for your answer at this Mac, or for another machine',
        ]);
        expect(holds(mac)).toStrictEqual(typed);
    });

    test('a change that waits for the one before it lends the turn of its act, so nothing waits for both', async () => {
        // Given - a question left open, and an act that says when its turn is lent
        const mac = await kept();
        const answered = Promise.withResolvers<undefined>();
        const opened = Promise.withResolvers<undefined>();
        mac.presence.holding = async () => {
            opened.resolve(undefined);
            await answered.promise;
        };
        const before = must(mac, 'vault.grant', grant);
        await opened.promise;
        const lent = Promise.withResolvers<string>();
        const acting = steppingOn(here, async (part) => {
            lent.resolve('lent');
            return await part();
        });

        // When - another change is asked behind it
        const changing = ask(mac.vault.calls, acting, 'vault.remove', { secret });
        const said = await Promise.race([lent.promise, Bun.sleep(1000).then(() => 'held')]);
        answered.resolve(undefined);
        await Promise.all([before, changing]);

        // Then - its turn was lent while it waited
        expect(said).toBe('lent');
    });

    test.each([
        ['vault.grant', { secret: 'other', to: 'web' }],
        ['vault.revoke', { from: 'web', secret }],
    ])(
        '%s of one machine waits for no other that is being handed its secrets',
        async (name, input) => {
            // Given - build and web approved, and build a guest that answers nothing yet as it starts
            const mac = await granted();
            await must(mac, 'vault.add', { name: 'other' });
            await must(mac, 'vault.grant', { secret, to: 'web' });
            mac.guests.forget('build');
            const answers = Promise.withResolvers<undefined>();
            const reached = Promise.withResolvers<undefined>();
            const run = mac.guests.run.bind(mac.guests);
            mac.guests.run = async (own, machine, command, words) => {
                if (machine === 'build') {
                    reached.resolve(undefined);
                    await answers.promise;
                }
                return await run(own, machine, command, words);
            };
            const starting = mac.vault.started(context, 'build');
            await reached.promise;

            // When - web is changed, then the secret itself is removed
            const said = await Promise.race([
                done(must(mac, name, input)),
                Bun.sleep(1000).then(() => 'waited'),
            ]);
            const removing = done(must(mac, 'vault.remove', { secret }));
            const removed = await Promise.race([removing, Bun.sleep(20).then(() => 'waited')]);
            answers.resolve(undefined);

            // Then - only the removal waited for what build is handed, and took it back after
            expect([said, removed]).toStrictEqual(['done', 'waited']);
            expect([await starting, await removing, holds(mac)]).toStrictEqual([
                undefined,
                'done',
                undefined,
            ]);
        },
    );

    test('a grant to a machine waits for what that machine is being handed', async () => {
        // Given - build started, and silent as it is handed its secret
        const mac = await granted();
        await must(mac, 'vault.add', { name: 'other' });
        mac.guests.forget('build');
        const answers = Promise.withResolvers<undefined>();
        const reached = Promise.withResolvers<undefined>();
        const run = mac.guests.run.bind(mac.guests);
        const asked: string[] = [];
        mac.guests.run = async (own, machine, command, words) => {
            asked.push(machine);
            reached.resolve(undefined);
            await answers.promise;
            return await run(own, machine, command, words);
        };
        const starting = mac.vault.started(context, 'build');
        await reached.promise;

        // When - it is granted another
        const granting = must(mac, 'vault.grant', { secret: 'other', to: 'build' });
        await Bun.sleep(20);
        const before = [...asked];
        answers.resolve(undefined);
        await Promise.all([starting, granting]);

        // Then - it was asked nothing for the grant until then
        expect(before).toStrictEqual(['build']);
        expect(holds(mac)).toStrictEqual(typed);
    });
});
