import { planning } from '../../../../../kernel/call/call.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { presenting } from '../../../../device/contract/presented.ts';
import { ask, code, must, newMac } from '../../../__tests__/vault/mac.ts';

const secret = 'deploy-token';
const inputs: Readonly<Record<string, unknown>> = {
    'vault.add': { name: 'other' },
    'vault.grant': { secret, to: 'web' },
    'vault.list': {},
    'vault.remove': { secret },
    'vault.revoke': { from: 'build', secret },
};

describe('far', () => {
    test('every call of the vault refuses a caller of the link by itself, planned or run, and changes nothing', async () => {
        // Given - a secret approved for build, and a caller of the link who gave the word, past any list of calls
        const mac = newMac();
        await must(mac, 'vault.add', { name: secret });
        await must(mac, 'vault.grant', { secret, to: 'build' });
        const before = await mac.shelf.all(background());
        const far = presenting(given(background()), 'ssh-ed25519 AAAA');

        // When - it asks each call the vault has, for its plan and then for its act
        const told: string[] = [];
        const calls = mac.vault.calls.map((one) => one.meta().name);
        for (const name of calls) {
            for (const context of name === 'vault.list' ? [far] : [planning(far), far]) {
                const { error } = await ask(mac.vault.calls, context, name, inputs[name]);
                told.push(code(error));
            }
        }
        const after = await mac.shelf.all(background());

        // Then - each refused as asked from afar, and the book, the keychain, the field and the sheet are as they were
        expect(told).toStrictEqual(Array.from({ length: 9 }, () => 'vault.far'));
        expect(after).toStrictEqual(before);
        expect([
            mac.keychain.items(),
            mac.field.reasons.length,
            mac.presence.asked.length,
        ]).toStrictEqual([[`vault.${secret}`], 1, 1]);
        expect(calls.toSorted()).toStrictEqual(Object.keys(inputs));
    });
});
