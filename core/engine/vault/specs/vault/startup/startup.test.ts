import { planning } from '../../../../../kernel/call/call.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { presenting } from '../../../../device/contract/presented.ts';
import { compose, declined } from '../../../composition.ts';
import { ask, clock, code, newMac, thrown } from '../__setup__/mac.ts';

const here = given(background());
const remote = presenting(here, 'ssh-ed25519 AAAA');
const name = 'deploy-token';
const to = 'build';
const grant = { secret: name, to };
const creation = 'build@20261130T000000Z';
const consumer = 'github';
const request = { name, machine: to, consumer, creation, started: true };
const expires = clock.now().getTime() + 60_000;

function local() {
    const { shelf, field, keychain, presence } = newMac();
    const seen: string[] = [];
    const scope = { creation, consumer, expires, throwaway: false };
    const state = { now: clock.now(), missing: false, fail: false };
    const vault = compose({
        clock: { now: () => state.now },
        field,
        shelf,
        keychain,
        presence,
        machines: async () => await Promise.resolve([to, 'web']),
        access: {
            target: async () => await Promise.resolve(state.missing ? undefined : { ...scope }),
            github: async (_context, target, value) => {
                if (state.fail) {
                    throw new Error('failed start');
                }
                seen.push(target.creation, String(value));
                await Promise.resolve();
            },
        },
    });
    const add = async () => await ask(vault.calls, here, 'vault.add', { name });
    const allow = async () => await ask(vault.calls, here, 'vault.grant', grant);
    return { vault, presence, keychain, state, scope, seen, add, allow };
}

describe('startup', () => {
    test('an item lost during approval cannot acquire a grant', async () => {
        // Given - the item disappears while the sheet is open
        const { keychain, presence, add, allow } = local();
        await add();
        presence.holding = async () => {
            await keychain.drop(here, 'vault.deploy-token');
        };

        // When - the owner approves
        const result = await allow();

        // Then - the book never grants an absent item
        expect(code(result.error)).toBe('vault.unknown');
    });

    test('an approval cannot cross a change in the granted lifetime', async () => {
        // Given - the old approval is on screen while the owner grants a longer lifetime
        const { vault, presence, scope, seen, add, allow } = local();
        await add();
        await allow();
        presence.holding = async () => {
            presence.holding = undefined;
            await ask(vault.calls, here, 'vault.revoke', { secret: name, from: to });
            scope.expires += 60_000;
            await allow();
        };

        // When - the owner approves the original prompt
        const error = await thrown(async () => {
            await vault.start(here, request);
        });

        // Then - the new grant still needs fresh approval for use
        expect([error, seen]).toStrictEqual(['vault.not-granted', []]);
    });

    test('no unavailable or disposable target may request approval or obtain a bare delivery', async () => {
        // Given - a local reference awaiting a creation
        const { vault, presence, add, allow, state, scope } = local();
        await add();

        // When - each precondition for a grant is missing
        state.missing = true;
        const missing = await allow();
        state.missing = false;
        scope.throwaway = true;
        const disposable = await allow();
        scope.throwaway = false;
        scope.creation = 'build';
        const unbound = await allow();
        scope.creation = creation;
        scope.expires = state.now.getTime();
        const expired = await allow();
        const remoteGrant = await ask(vault.calls, remote, 'vault.grant', grant);
        const bare = await thrown(async () => await vault.deliver(here, to, name));

        // Then - every grant fails before presence and the raw route is closed
        expect(
            [missing, disposable, unbound, expired, remoteGrant].map((result) =>
                code(result.error),
            ),
        ).toStrictEqual([
            'vault.unknown-machine',
            'vault.bench-denied',
            'vault.unknown-machine',
            'vault.unknown-machine',
            'vault.no-presence',
        ]);
        expect([presence.asked, bare]).toStrictEqual([[], 'vault.not-granted']);
    });

    test('only an approved start for this live creation and consumer may take the reference', async () => {
        // Given - the machine starts before approval, then obtains its own grant
        const { vault, add, allow, seen, state, scope } = local();
        await add();
        const use = async (input = request) =>
            await thrown(async () => {
                await vault.start(here, input);
            });
        const before = await use();
        const approval = await allow();

        // When - each identity, lifetime or start condition changes in turn
        const errors = [
            await use({ ...request, machine: 'web' }),
            await use({ ...request, name: 'other' }),
            await use({ ...request, consumer: 'other' }),
            await use({ ...request, started: false }),
            await thrown(async () => {
                await vault.start(remote, request);
            }),
            await thrown(async () => await vault.deliver(here, to, name)),
        ];
        state.missing = true;
        errors.push(await use());
        state.missing = false;
        scope.throwaway = true;
        errors.push(await use());
        scope.throwaway = false;
        scope.creation = 'build@20261201T000000Z';
        errors.push(await use(), await use({ ...request, creation: scope.creation }));
        scope.creation = creation;
        state.now = new Date(expires);
        scope.expires += 60_000;
        errors.push(await use());
        state.now = clock.now();
        scope.expires = expires;
        const success = await use();
        await ask(vault.calls, here, 'vault.revoke', { secret: name, from: to });
        const after = await use();

        // Then - one delivery remains in the consumer even after revocation
        expect([before, code(approval.error), success, after]).toStrictEqual([
            'vault.not-granted',
            '',
            '',
            'vault.not-granted',
        ]);
        expect(errors).toStrictEqual([
            'vault.not-granted',
            'vault.unknown',
            'vault.not-granted',
            'vault.not-granted',
            'vault.far',
            'vault.not-granted',
            'vault.not-granted',
            'vault.bench-denied',
            'vault.not-granted',
            'vault.not-granted',
            'vault.not-granted',
        ]);
        expect(seen).toStrictEqual([creation, 'vault:deploy-token']);
    });

    test('a revoked grant, a changed creation or a failed consumer releases no reply', async () => {
        // Given - an approved local reference
        const { vault, presence, add, allow, seen, scope, state } = local();
        await add();
        await allow();
        const use = async () =>
            await thrown(async () => {
                await vault.start(here, request);
            });

        // When - the approved target changes during the prompt or the consumer fails
        presence.holding = async () => {
            scope.creation = 'build@20261201T000000Z';
            await Promise.resolve();
        };
        const changed = await use();
        scope.creation = creation;
        presence.holding = undefined;
        state.fail = true;
        const failed = await use();
        state.fail = false;
        presence.holding = async () => {
            await ask(vault.calls, here, 'vault.revoke', { secret: name, from: to });
        };
        const revoked = await use();

        // Then - no access follows stale approval or a failed handoff
        expect([changed, failed, revoked, seen]).toStrictEqual([
            'vault.not-granted',
            'vault.not-granted',
            'vault.not-granted',
            [],
        ]);
    });

    test('startup, reads, plans and invalid targets ask nobody and each grant asks afresh', async () => {
        // Given - an engine starts and reads the available plans
        const { vault, presence, add, allow, scope } = local();
        await ask(vault.calls, here, 'vault.list', {});
        await add();
        await ask(vault.calls, planning(here), 'vault.grant', grant);
        await ask(vault.calls, remote, 'vault.grant', grant);
        scope.consumer = 'unknown';
        await allow();
        scope.consumer = consumer;
        const before = presence.asked.length;

        // When - the owner authorizes a grant and two starts, then declines the next one
        await allow();
        await vault.start(here, request);
        await vault.start(here, request);
        presence.answer = declined;
        const refusal = await thrown(async () => {
            await vault.start(here, request);
        });

        // Then - the local prompt identifies the consumer, machine and name every time
        expect([before, presence.asked.length, refusal]).toStrictEqual([
            0,
            4,
            'vault.presence-refused',
        ]);
        expect(
            presence.asked.every((reason) =>
                [consumer, creation, name].every((part) => reason.includes(part)),
            ),
        ).toBe(true);
    });
});
