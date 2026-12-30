import { device } from '../../../../device/__tests__/device/lines.ts';
import { ask, code, newMac, paired } from '../../../../device/__tests__/device/mac.ts';
import { presenting } from '../../../../device/contract/presented.ts';
import { context, setup } from '../../../__tests__/rules/calls.ts';

async function local(): Promise<void> {
    // Given - a paired phone with access to rules and upkeep
    const { rules } = setup();
    const mac = newMac(() => ['rules', 'upkeep']);
    const key = device();
    await paired(mac, 'phone', key, 'rules,upkeep');
    const door = mac.brick.door(rules.calls);
    const answers: string[] = [];

    // When - ask the remote door to edit the switches and schedule
    for (const name of ['rules.enable', 'rules.disable', 'rules.choose', 'upkeep.set']) {
        const { error } = await ask(door, presenting(context, key), name, {});
        answers.push(code(error));
    }

    // Then - each write returns device.here-only
    expect(answers).toStrictEqual([
        'device.here-only',
        'device.here-only',
        'device.here-only',
        'device.here-only',
    ]);
}

describe('door', () => {
    test('a paired Mac cannot write a switch or the hour', local);
});
