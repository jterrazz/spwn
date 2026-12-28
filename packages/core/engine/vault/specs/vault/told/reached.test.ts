import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import {
    background,
    managerOutput,
    recordedOutput,
    recordedTarget,
    recording,
    recordTarget,
} from '../../../../../kernel/confirmation/context.ts';
import { hidden } from '../../../../../kernel/secret/hidden.ts';
import { ask, must, newMac } from '../../../__tests__/vault/mac.ts';

const act = 'machines.start-again';

// value: the context of an act of another brick that has said what it did, and to which machine.
function saying() {
    const context = recording(given(background()), act);
    managerOutput(context, { output: 'it began again' });
    recordTarget(context, act, 'build');
    return context;
}

describe('reached', () => {
    test('an act that has every item forgotten names no secret, so its line keeps its words and its machine', async () => {
        // Given - a secret kept, and an act that spoke
        const mac = newMac();
        await must(mac, 'vault.add', { name: 'deploy-token' });
        const context = saying();

        // When - it has the vault forget every item
        const went = await mac.vault.forget(context);

        // Then - its line is as it said it
        expect(went).toBe(1);
        expect([recordedOutput(context), recordedTarget(context)]).toStrictEqual([
            'it began again',
            'build',
        ]);
    });

    test('an act that reads the names of the secrets, itself or through another act, has its line hidden', async () => {
        // Given - an act that asks the vault itself, and one that asks through another act
        const mac = newMac();
        const itself = saying();
        const above = saying();

        // When - each reaches the list
        await ask(mac.vault.calls, itself, 'vault.list', {});
        await ask(mac.vault.calls, recording(above, 'machines.other'), 'vault.list', {});

        // Then - both lines hide what they said
        const lines = [itself, above].map((one) => [recordedOutput(one), recordedTarget(one)]);
        expect(lines).toStrictEqual([
            [hidden, hidden],
            [hidden, hidden],
        ]);
    });
});
