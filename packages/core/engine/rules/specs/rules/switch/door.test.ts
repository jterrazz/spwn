import { presenting } from '../../../../device/contract/presented.ts';
import { device } from '../../../../device/specs/device/__setup__/lines.ts';
import { ask, code, newMac, paired } from '../../../../device/specs/device/__setup__/mac.ts';
import { context, setup } from '../__setup__/calls.ts';

async function local(): Promise<void> {
    const { rules } = setup();
    const mac = newMac(() => ['rules', 'upkeep']);
    const key = device();
    await paired(mac, 'phone', key, 'rules,upkeep');
    const door = mac.brick.door(rules.calls);
    const answers: string[] = [];
    for (const name of ['rules.enable', 'rules.disable', 'rules.choose', 'upkeep.set']) {
        const { error } = await ask(door, presenting(context, key), name, {});
        answers.push(code(error));
    }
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
