import { given } from '../../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../../kernel/record/process.ts';
import { compose } from '../../../../composition.ts';
import type { Device } from '../../../../composition.ts';
import { presenting } from '../../../../contract/presented.ts';
import { Anchor } from '../../__setup__/anchor.adapter.ts';
import { clock } from '../../__setup__/fake.ts';
import { Key } from '../../__setup__/key.ts';
import { device } from '../../__setup__/lines.ts';
import { ask } from '../../__setup__/mac.ts';
import { Presence } from '../../__setup__/presence.ts';

// value: the device brick run whole, as the engine ships it and on fakes, in a program of its own whose home holds
// the owner's keys and whose environment names his agent: it says `done` once every door of the brick was asked.

const context = given(background());
const encoder = new TextEncoder();
const families = (): readonly string[] => ['devices', 'machines'];

async function everyDoor(brick: Device): Promise<void> {
    const phone = device();
    const calls: readonly (readonly [string, unknown])[] = [
        ['devices.list', {}],
        ['devices.show', {}],
        ['devices.pair', { key: phone, name: 'phone' }],
        ['devices.show', { device: 'phone' }],
        ['devices.forget', { device: 'phone' }],
    ];
    for (const [name, input] of calls) {
        await ask(brick.calls, context, name, input);
    }
    const behind = brick.door(brick.calls);
    await ask(behind, presenting(context, phone), 'devices.list', {});
    const attempts = [
        async () => await brick.admit(context, phone, 'machines'),
        async () => await brick.recognize(context, phone),
        async () => await brick.own(context),
        async () => await brick.sign(context, encoder.encode('a hello')),
        async () => await brick.named(context, 'phone'),
    ];
    for (const attempt of attempts) {
        await attempt().catch(() => undefined);
    }
    brick.proves(phone, encoder.encode('a hello'), new Uint8Array(64));
}

await everyDoor(compose({ clock, families, shelf: inProcess() }));
await everyDoor(
    compose({
        anchor: new Anchor(),
        clock,
        families,
        key: new Key(),
        presence: new Presence(),
        shelf: inProcess(),
    }),
);
console.log('done');
