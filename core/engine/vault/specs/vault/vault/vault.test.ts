import { planning } from '../../../../../kernel/call/call.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { presenting } from '../../../../device/contract/presented.ts';
import { absent, accepted, compose, declined } from '../../../composition.ts';
import type { Answer } from '../../../composition.ts';
import { assertRemoved, assertRow } from '../__setup__/answers.ts';
import { ask, asked, clock, code, list, must, newMac, thrown, typed } from '../__setup__/mac.ts';

const context = background();
const decoder = new TextDecoder();
const clear = decoder.decode(typed);

async function excluded(): Promise<void> {
    let denied = false;
    const mac = newMac(async () => await Promise.resolve(denied));
    await must(mac, 'vault.add', { name: 'deploy-token' });
    await must(mac, 'vault.grant', { secret: 'deploy-token', to: 'build' });
    denied = true;
    const grant = await asked(mac, 'vault.grant', { secret: 'deploy-token', to: 'build' });
    const delivery = await thrown(
        async () => await mac.vault.deliver(context, 'build', 'deploy-token'),
    );
    expect([code(grant.error), delivery]).toStrictEqual([
        'vault.bench-denied',
        'vault.bench-denied',
    ]);
}

describe('vault', () => {
    test('the bench rule denies grants and delivery on an existing grant', excluded);

    test('testTheVaultStartsEmpty', async () => {
        // Given - a Mac whose vault keeps nothing yet
        const mac = newMac();

        // When - its secrets are listed
        const listing = await list(mac);

        // Then - the list is empty, never absent
        expect(listing.secrets).toStrictEqual([]);
    });

    test('testASecretIsTypedAtThisMacKeptInTheKeychainAndNamedInTheBook', async () => {
        // Given - a Mac whose owner types a value in the field it shows
        const mac = newMac();

        // When - a secret is added by typing it, then another from this Mac's own sign-in
        const row = await must(mac, 'vault.add', { name: 'deploy-token' });
        const items = mac.keychain.items();
        await must(mac, 'vault.add', { 'from-sign-in': 'github', kind: 'key', name: 'gh' });
        const listing = await list(mac);

        // Then - the value is kept in the keychain, the book names it, and the sign-in asked for no field
        assertRow(row);
        expect(row).toStrictEqual({
            added: '2026-11-30T06:00:00Z',
            granted: [],
            kind: 'token',
            name: 'deploy-token',
        });
        expect([
            mac.field.reasons.length,
            mac.field.reasons[0]?.includes('deploy-token'),
        ]).toStrictEqual([1, true]);
        expect(items).toStrictEqual(['vault.deploy-token']);
        expect(listing.secrets.map((one) => [one.name, one.kind])).toStrictEqual([
            ['deploy-token', 'token'],
            ['gh', 'key'],
        ]);
    });

    test('testNoValueIsInAnAnswerTheBookOrAPlan', async () => {
        // Given - a Mac that keeps a password granted to a machine
        const mac = newMac();
        await must(mac, 'vault.add', { kind: 'password', name: 'deploy-token' });
        await must(mac, 'vault.grant', { secret: 'deploy-token', to: 'build' });

        // When - it lists, revokes, removes and plans an addition, and its memory is read whole
        const planned = await ask(mac.vault.calls, planning(given(context)), 'vault.add', {
            name: 'other',
        });
        const said = [
            await must(mac, 'vault.list', {}),
            await must(mac, 'vault.revoke', { from: 'build', secret: 'deploy-token' }),
            await must(mac, 'vault.remove', { secret: 'deploy-token' }),
            planned.out,
        ].map((one) => JSON.stringify(one));
        const all = await mac.shelf.all(context);
        const rows = all.map((one) => decoder.decode(one.document));

        // Then - no answer, no plan and no row of the memory holds the value
        expect([...said, ...rows].filter((one) => one.includes(clear))).toStrictEqual([]);
        expect(said[3]).toContain('steps');
    });

    test('testAnAdditionIsRefusedByTheRuleItBreaksAndKeepsNothing', async () => {
        // Given - Macs that keep one secret, with a keychain locked, whose owner types nothing, or that show no field
        const mac = newMac();
        await must(mac, 'vault.add', { name: 'kept' });
        const locked = newMac();
        locked.keychain.locked = true;
        const blank = newMac();
        blank.field.typing = undefined;
        const none = compose({ clock, shelf: inProcess() });

        // When - each addition breaks one rule
        const cases = [
            [mac.vault.calls, { name: 'Deploy' }],
            [mac.vault.calls, { kind: 'certificate', name: 'other' }],
            [mac.vault.calls, { name: 'kept' }],
            [mac.vault.calls, { 'from-sign-in': 'gitlab', name: 'other' }],
            [locked.vault.calls, { name: 'other' }],
            [blank.vault.calls, { name: 'other' }],
            [none.calls, { name: 'other' }],
        ] as const;
        const codes: string[] = [];
        for (const [calls, input] of cases) {
            const { error } = await ask(calls, given(context), 'vault.add', input);
            codes.push(code(error));
        }
        const listed = [await list(mac), await list(locked), await list(blank)];

        // Then - each is refused by its rule, and nothing refused is kept
        expect(codes).toStrictEqual([
            'vault.bad-name',
            'vault.bad-kind',
            'vault.duplicate',
            'vault.no-sign-in',
            'vault.no-keychain',
            'vault.blank',
            'vault.no-field',
        ]);
        expect(listed.map((one) => one.secrets.length)).toStrictEqual([1, 0, 0]);
    });

    test('testTheOwnerIsAskedAtThisMacForEveryGrant', async () => {
        // Given - a Mac that keeps a secret, granted, revoked and granted again
        const mac = newMac();
        await must(mac, 'vault.add', { name: 'deploy-token' });
        await must(mac, 'vault.grant', { secret: 'deploy-token', to: 'web' });
        await must(mac, 'vault.revoke', { from: 'web', secret: 'deploy-token' });
        await must(mac, 'vault.grant', { secret: 'deploy-token', to: 'web' });
        const twice = mac.presence.asked.length;

        // When - each grant breaks one rule, or the owner answers otherwise
        const cases: readonly (readonly [Answer, string, string])[] = [
            [accepted, 'gone', 'build'],
            [accepted, 'deploy-token', 'far-mac-build'],
            [accepted, 'deploy-token', 'web'],
            [declined, 'deploy-token', 'build'],
            [absent, 'deploy-token', 'build'],
        ];
        const codes: string[] = [];
        for (const [answer, secret, to] of cases) {
            mac.presence.answer = answer;
            const { error } = await asked(mac, 'vault.grant', { secret, to });
            codes.push(code(error));
        }
        const listing = await list(mac);

        // Then - the owner was asked for each grant, each refusal is its own, and none was written
        expect(twice).toBe(2);
        expect(codes).toStrictEqual([
            'vault.unknown',
            'vault.unknown-machine',
            'vault.already-granted',
            'vault.presence-refused',
            'vault.no-presence',
        ]);
        expect(listing.secrets[0]?.granted).toStrictEqual(['web']);
    });

    test('testARevokedGrantStopsTheNextDelivery', async () => {
        // Given - a Mac that keeps a secret no machine is granted
        const mac = newMac();
        await must(mac, 'vault.add', { name: 'deploy-token' });

        // When - it is delivered before a grant, after it, and after a revoke
        const before = await thrown(
            async () => await mac.vault.deliver(context, 'build', 'deploy-token'),
        );
        await must(mac, 'vault.grant', { secret: 'deploy-token', to: 'build' });
        const delivered = await mac.vault.deliver(context, 'build', 'deploy-token');
        await must(mac, 'vault.revoke', { from: 'build', secret: 'deploy-token' });
        const after = await thrown(
            async () => await mac.vault.deliver(context, 'build', 'deploy-token'),
        );
        const again = await asked(mac, 'vault.revoke', { from: 'build', secret: 'deploy-token' });
        const gone = await asked(mac, 'vault.revoke', { from: 'build', secret: 'gone' });

        // Then - only the granted machine received the value, which marshals as its name, and the revoke stopped it
        expect(before).toBe('vault.not-granted');
        expect(decoder.decode(delivered.reveal())).toBe(clear);
        expect(JSON.stringify(delivered)).not.toContain(clear);
        expect([after, code(again.error), code(gone.error)]).toStrictEqual([
            'vault.not-granted',
            'vault.not-granted',
            'vault.unknown',
        ]);
    });

    test('testADeliveryReachesAMachineOfThisMacAloneAskedHere', async () => {
        // Given - a Mac that granted a secret to its machine build
        const mac = newMac();
        await must(mac, 'vault.add', { name: 'deploy-token' });
        await must(mac, 'vault.grant', { secret: 'deploy-token', to: 'build' });

        // When - it is asked through the link, for a machine no longer of this Mac, and from a locked keychain
        const far = await thrown(
            async () =>
                await mac.vault.deliver(
                    presenting(context, 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIStandInOfAPhoneKey'),
                    'build',
                    'deploy-token',
                ),
        );
        mac.machines = ['web'];
        const elsewhere = await thrown(
            async () => await mac.vault.deliver(context, 'build', 'deploy-token'),
        );
        mac.machines = ['build', 'web'];
        mac.keychain.locked = true;
        const locked = await thrown(
            async () => await mac.vault.deliver(context, 'build', 'deploy-token'),
        );

        // Then - each delivery is refused by its own rule
        expect([far, elsewhere, locked]).toStrictEqual([
            'vault.far',
            'vault.unknown-machine',
            'vault.no-keychain',
        ]);
    });

    test('testForgettingTheItemsOfSpwnIsRefusedWhenAskedThroughTheLink', async () => {
        // Given - a Mac that keeps a secret in its keychain
        const mac = newMac();
        await must(mac, 'vault.add', { name: 'deploy-token' });
        const before = mac.keychain.items();

        // When - every item is forgotten through the link, then by this Mac's own engine
        const far = await thrown(
            async () =>
                await mac.vault.forget(
                    presenting(context, 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIStandInOfAPhoneKey'),
                ),
        );
        const kept = mac.keychain.items();
        const went = await mac.vault.forget(context);

        // Then - the link was refused and the keychain kept its items, and the engine's own forgetting took them
        expect([far, kept, went]).toStrictEqual(['vault.far', before, before.length]);
    });

    test('testARemovalEndsEveryGrantAndLeavesTheVaultWhenTheKeychainRefuses', async () => {
        // Given - a Mac that granted a secret to two machines, and whose keychain refuses at first
        const mac = newMac();
        await must(mac, 'vault.add', { name: 'deploy-token' });
        await must(mac, 'vault.grant', { secret: 'deploy-token', to: 'build' });
        await must(mac, 'vault.grant', { secret: 'deploy-token', to: 'web' });
        mac.keychain.refusing = true;

        // When - it is removed past the refusing keychain, then once it answers, then delivered and removed again
        const refused = await asked(mac, 'vault.remove', { secret: 'deploy-token' });
        const before = await list(mac);
        mac.keychain.refusing = false;
        const removed = await must(mac, 'vault.remove', { secret: 'deploy-token' });
        const delivered = await thrown(
            async () => await mac.vault.deliver(context, 'build', 'deploy-token'),
        );
        const again = await asked(mac, 'vault.remove', { secret: 'deploy-token' });
        const after = await list(mac);

        // Then - the refusal changed nothing, and the removal took the value, the entry and both grants
        assertRemoved(removed);
        expect([code(refused.error), before.secrets.length, removed.ended]).toStrictEqual([
            'vault.no-keychain',
            1,
            ['build', 'web'],
        ]);
        expect([mac.keychain.items(), after.secrets]).toStrictEqual([[], []]);
        expect([delivered, code(again.error)]).toStrictEqual(['vault.unknown', 'vault.unknown']);
    });

    test('testARemovalAndARevokeAskForTheWord', async () => {
        // Given - a Mac that granted a secret to its machine build
        const mac = newMac();
        await must(mac, 'vault.add', { name: 'deploy-token' });
        await must(mac, 'vault.grant', { secret: 'deploy-token', to: 'build' });

        // When - a revoke and a removal are asked with no word
        const revoked = await ask(mac.vault.calls, context, 'vault.revoke', {
            from: 'build',
            secret: 'deploy-token',
        });
        const removed = await ask(mac.vault.calls, context, 'vault.remove', {
            secret: 'deploy-token',
        });
        const listing = await list(mac);

        // Then - each asks for the word, and the vault is as it was
        expect([code(revoked.error), code(removed.error)]).toStrictEqual([
            'confirmation.needed',
            'confirmation.needed',
        ]);
        expect(listing.secrets.map((one) => one.granted)).toStrictEqual([['build']]);
    });

    test('testEveryCallOfTheVaultIsAnsweredAtThisMacAlone', () => {
        // Given - a Mac's vault
        const mac = newMac();

        // When - its calls are read
        const calls = mac.vault.calls.map((one) => [one.meta().name, one.meta().far]);

        // Then - it answers five calls, none of them from afar
        expect(calls).toStrictEqual([
            ['vault.list', false],
            ['vault.add', false],
            ['vault.remove', false],
            ['vault.grant', false],
            ['vault.revoke', false],
        ]);
    });
});
