import { planning } from '../../../../../kernel/call/call.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import { compose } from '../../../composition.ts';
import type { Mac } from '../__setup__/mac.ts';
import {
    ask,
    asked,
    clock,
    code,
    creationIn,
    list,
    must,
    newMac,
    signedIn,
    thrown,
    typed,
} from '../__setup__/mac.ts';

const here = given(background());
const name = 'deploy-token';
const other = 'unrelated';

function restart(mac: Mac): Mac {
    const { shelf, field, keychain, presence } = mac;
    return {
        ...mac,
        vault: compose({
            clock,
            creation: async (_context, machine) => await creationIn(mac, machine),
            shelf,
            field,
            keychain,
            presence,
            machines: async () => await Promise.resolve(mac.machines),
        }),
    };
}

async function seeded(): Promise<Mac> {
    const mac = newMac();
    mac.field.typing = signedIn;
    await must(mac, 'vault.add', { name: other });
    mac.field.typing = typed;
    await must(mac, 'vault.grant', { secret: other, to: 'web' });
    return mac;
}

function stop(): never {
    throw new Error('interrupted');
}

function interrupt(mac: Mac, at: 'add' | 'remove', when: 'after' | 'before', book: boolean): void {
    const put = mac.shelf.put.bind(mac.shelf);
    const add = mac.keychain.add.bind(mac.keychain);
    const drop = mac.keychain.drop.bind(mac.keychain);
    if (book) {
        mac.shelf.put = async (context, store, key, document) => {
            if (key !== 'book') {
                await put(context, store, key, document);
                return;
            }
            mac.shelf.put = put;
            if (when === 'before') {
                stop();
            }
            await put(context, store, key, document);
            stop();
        };
    } else if (at === 'add') {
        mac.keychain.add = async (context, item, value) => {
            mac.keychain.add = add;
            if (when === 'before') {
                stop();
            }
            await add(context, item, value);
            return stop();
        };
    } else {
        mac.keychain.drop = async (context, item) => {
            mac.keychain.drop = drop;
            if (when === 'before') {
                stop();
            }
            await drop(context, item);
            stop();
        };
    }
}

describe('interruption', () => {
    test('a failed book write warns the owner to check the stored name', async () => {
        // Given - the value lands but the book write fails
        const mac = await seeded();
        interrupt(mac, 'add', 'before', true);

        // When - the owner gets the refusal
        const result = await asked(mac, 'vault.add', { name });
        const failure = held(result.error);

        // Then - the failure acknowledges that some changes may remain
        expect(failure?.mode.when).toContain('check');
        expect(failure?.repair).toMatch(/^try `spwn vault list` before/u);
    });

    test('a book without its item offers no grant until removal and re-entry', async () => {
        // Given - a record with no corresponding item
        const mac = await seeded();
        await mac.keychain.drop(here, 'vault.unrelated');

        // When - the owner plans and requests access before repairing it
        const input = { secret: other, to: 'build' };
        const plan = await ask(mac.vault.calls, planning(here), 'vault.grant', input);
        const grant = await asked(mac, 'vault.grant', input);
        await must(mac, 'vault.remove', { secret: other });
        await must(mac, 'vault.add', { name: other });
        const listing = await list(mac);

        // Then - no prompt and no old grant survive, and the refusal says how to repair the name
        expect(held(plan.error)?.repair).toContain('spwn vault remove unrelated --yes');
        expect([code(plan.error), code(grant.error), mac.presence.asked.length]).toStrictEqual([
            'vault.unknown',
            'vault.unknown',
            1,
        ]);
        expect(listing.secrets[0]?.granted).toStrictEqual([]);
    });

    test('an interrupted addition cannot overwrite an orphan or silently grant it', async () => {
        // Given - every boundary of the item and book writes
        const seen = [];
        for (const book of [false, true]) {
            for (const when of ['before', 'after'] as const) {
                const mac = await seeded();
                interrupt(mac, 'add', when, book);
                const failed = await asked(mac, 'vault.add', { name });

                // When - the process restarts and the owner retries
                const next = restart(mac);
                const delivery = await thrown(
                    async () => await next.vault.deliver(here, 'build', name),
                );
                const retry = await asked(next, 'vault.add', { name });
                const old = await next.vault.deliver(here, 'web', other);
                seen.push([failed.error !== undefined, delivery, code(retry.error), old.reveal()]);
                await must(next, 'vault.remove', { secret: name });
                await must(next, 'vault.add', { name });
            }
        }

        // Then - only the first interruption can be retried directly
        expect(seen).toStrictEqual([
            [true, 'vault.unknown', '', signedIn],
            [true, 'vault.unknown', 'vault.duplicate', signedIn],
            [true, 'vault.unknown', 'vault.duplicate', signedIn],
            [true, 'vault.not-granted', 'vault.duplicate', signedIn],
        ]);
    });

    test('a failed removal marker write or cleanup can be retried after restarting', async () => {
        // Given - the shelf stops before or after either change to the removal marker
        const seen = [];
        for (const change of ['put', 'delete'] as const) {
            for (const when of ['before', 'after'] as const) {
                const mac = await seeded();
                await must(mac, 'vault.add', { name });
                await must(mac, 'vault.grant', { secret: name, to: 'build' });
                const put = mac.shelf.put.bind(mac.shelf);
                const drop = mac.shelf.delete.bind(mac.shelf);
                const interruptMarker = async (action: () => Promise<void>): Promise<void> => {
                    if (when === 'after') {
                        await action();
                    }
                    stop();
                };
                if (change === 'put') {
                    mac.shelf.put = async (...args) => {
                        await interruptMarker(async () => {
                            await put(...args);
                        });
                    };
                } else {
                    mac.shelf.delete = async (...args) => {
                        await interruptMarker(async () => {
                            await drop(...args);
                        });
                    };
                }

                // When - the process restarts and the owner retries
                const failed = await asked(mac, 'vault.remove', { secret: name });
                mac.shelf.put = put;
                mac.shelf.delete = drop;
                const next = restart(mac);
                const access = await thrown(
                    async () => await next.vault.deliver(here, 'build', name),
                );
                const retry = await asked(next, 'vault.remove', { secret: name });
                const old = await next.vault.deliver(here, 'web', other);
                seen.push([code(failed.error), access, code(retry.error), old.reveal()]);
            }
        }

        // Then - before the marker lands the original survives, afterwards no grant can be used
        expect(seen).toStrictEqual([
            ['vault.no-keychain', '', '', signedIn],
            ['vault.no-keychain', 'vault.unknown', '', signedIn],
            ['vault.no-keychain', 'vault.unknown', '', signedIn],
            ['vault.no-keychain', 'vault.unknown', 'vault.unknown', signedIn],
        ]);
    });

    test('an interrupted removal never exposes a replacement through the old grant', async () => {
        // Given - a grant and every boundary of the two removal writes
        const seen = [];
        for (const book of [false, true]) {
            for (const when of ['before', 'after'] as const) {
                const mac = await seeded();
                await must(mac, 'vault.add', { name });
                await must(mac, 'vault.grant', { secret: name, to: 'build' });
                interrupt(mac, 'remove', when, book);
                const failed = await asked(mac, 'vault.remove', { secret: name });

                // When - a replacement appears under the name before the owner can reconcile
                const next = restart(mac);
                await next.keychain.keep(
                    here,
                    'vault.deploy-token',
                    hold('replacement', Uint8Array.of(7, 42)),
                );
                const delivery = await thrown(
                    async () => await next.vault.deliver(here, 'build', name),
                );
                const grant = await asked(next, 'vault.grant', { secret: name, to: 'web' });
                const plan = await ask(next.vault.calls, planning(here), 'vault.remove', {
                    secret: name,
                });
                await must(next, 'vault.remove', { secret: name });
                const old = await next.vault.deliver(here, 'web', other);
                const listing = await list(next);
                seen.push([
                    failed.error !== undefined,
                    delivery,
                    code(grant.error),
                    code(plan.error),
                    old.reveal(),
                    listing.secrets.length,
                ]);
            }
        }

        // Then - reconciliation touches the named entry alone
        expect(seen).toStrictEqual(
            Array.from({ length: 4 }, () => [
                true,
                'vault.unknown',
                'vault.unknown',
                '',
                signedIn,
                1,
            ]),
        );
    });
});
