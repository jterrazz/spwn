import {
    askFar,
    dialOf,
    newMacOf,
    pairOf,
} from '../../../../../engine/link/specs/link/__setup__/linktest.ts';
import { anything } from '../../../../../engine/link/specs/link/__setup__/specimen.ts';
import { Wire } from '../../../../../engine/link/specs/link/__setup__/transport.adapter.ts';
import { given, withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { fleet, seen } from '../__setup__/fleet.ts';

async function pairedFleet(device: string, guest: string) {
    const local = fleet(guest);
    const adds = (local.part.calls ?? []).map((bound) => bound(local.mac));
    return { ...local, door: await newMacOf(device, '0.42.0', { adds }) };
}
async function checkResult(): Promise<void> {
    const here = await pairedFleet('studio', 'dev');
    const there = await pairedFleet('mini', 'other');
    await pairOf(here.door, there.door);
    await pairOf(there.door, here.door);
    const dialed = await dialOf(here.door, there.door);
    if (dialed.peer === undefined) {
        throw new Error('the paired door did not answer');
    }
    await here.door.link.ask(
        background(),
        dialed.peer,
        { name: 'settings.set', answers: anything },
        { name: 'timezone', value: 'utc', all: 'true' },
    );
    const levels = await askFar(here.door, dialed, 'settings.levels');
    const near = await here.values.get('dev', 'timezone');
    const far = await there.values.get('other', 'timezone');
    expect([near, far]).toStrictEqual([
        ['', false],
        ['utc', true],
    ]);
    expect(JSON.stringify(levels)).toContain('"machine":"other"');
}
async function independent() {
    const here = await pairedFleet('studio', 'dev');
    const there = await pairedFleet('mini', 'other');
    await pairOf(here.door, there.door);
    await pairOf(there.door, here.door);
    const wire = new Wire(here.door.line, there.door);
    const send = wire.send.bind(wire);
    const dialed = await here.door.link.dial(
        background(),
        there.door.line,
        Object.assign(wire, {
            send: async (_caller: unknown, frame: Uint8Array) => await send(background(), frame),
        }),
    );
    if (dialed.peer === undefined) {
        throw new Error('the paired door did not answer');
    }
    return { here, there, peer: dialed.peer, wire };
}

async function unwatched(): Promise<void> {
    const { here, there, peer, wire } = await independent();
    there.stopped.add('This Mac');
    await there.mac.command('settings', 'set', 'timezone', 'utc', '--all');
    there.stopped.clear();
    const before = await there.memory.all(background());
    const frames = wire.sent();
    const codes = [];
    for (const [name, input] of [
        ['settings.set', { name: 'timezone', value: 'paris', all: 'true' }],
        ['settings.set', { name: 'timezone', value: 'paris', 'with-machines': 'true' }],
        ['settings.refresh', { name: 'timezone' }],
    ] as const) {
        try {
            await here.door.link.ask(
                withheld(background()),
                peer,
                { name, answers: anything },
                input,
            );
        } catch (error) {
            codes.push(held(error)?.mode.code);
        }
    }
    const after = await there.memory.all(background());
    const values = await Promise.all(
        ['This Mac', 'other', 'lab'].map(
            async (machine) => await there.values.get(machine, 'timezone'),
        ),
    );
    expect(codes).toStrictEqual(Array.from({ length: 3 }, () => 'setting.level-unwatched'));
    expect(wire.sent()).toStrictEqual(frames);
    expect(after).toStrictEqual(before);
    expect(values).toStrictEqual([
        ['', false],
        ['utc', true],
        ['utc', true],
    ]);
}

async function inherited(): Promise<void> {
    const { here, there, peer, wire } = await independent();
    const call = { name: 'settings.set', answers: anything };
    const input = { name: 'timezone', value: 'utc' };
    await here.door.link.ask(background(), peer, call, { ...input, all: 'true' });
    const before = await there.memory.all(background());
    const frames = wire.sent();
    let code = '';
    try {
        await here.door.link.ask(withheld(background()), peer, call, input);
    } catch (error) {
        code = held(error)?.mode.code ?? '';
    }
    const after = await there.memory.all(background());
    const sent = wire.sent();
    const values = await Promise.all(
        ['This Mac', 'other', 'lab'].map(
            async (machine) => await there.values.get(machine, 'timezone'),
        ),
    );
    await here.door.link.ask(background(), peer, call, { ...input, value: 'paris', all: 'true' });
    const later = await there.values.get('This Mac', 'timezone');
    expect([code, sent, after, values, later]).toStrictEqual([
        'setting.level-unwatched',
        frames,
        before,
        [
            ['utc', true],
            ['utc', true],
            ['utc', true],
        ],
        ['paris', true],
    ]);
}

async function remoteYes(): Promise<void> {
    const { here, there, peer } = await independent();
    await there.mac.command('settings', 'set', 'timezone', 'utc', '--all');
    there.files.set('other', '{"timezone":"paris"}');
    const question = await there.mac.command('settings', 'unset', 'timezone', '--all');
    there.files.clear();
    const before = await there.memory.all(background());
    let refusal = '';
    try {
        await here.door.link.ask(
            given(background()),
            peer,
            { name: 'settings.unset', answers: anything },
            { name: 'timezone', all: 'true' },
        );
    } catch (error) {
        refusal = String(error);
    }
    const reply = await there.mac.command(
        'settings',
        'unset',
        'timezone',
        '--all',
        '--yes',
        '--seen',
        seen(question[2]),
    );
    const after = await there.memory.all(background());
    expect(reply[2]).toContain('confirmation.needed');
    expect(reply[2]).toContain('other');
    expect(refusal).toContain('link.answered');
    expect(refusal).toContain('confirmation.needed');
    expect(after).toStrictEqual(before);
}

describe('far', () => {
    test('withheld changes never send a frame to an independently watched door', unwatched);

    test('a withheld equal bare set cannot pin an inheriting remote machine', inherited);

    test('a local yes does not confirm removal on another engine', remoteYes);

    test('only the paired answering engine applies its choices', checkResult);
});
