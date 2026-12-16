import {
    askFar,
    dialOf,
    newMacOf,
    pairOf,
} from '../../../../../engine/link/specs/link/__setup__/linktest.ts';
import { anything } from '../../../../../engine/link/specs/link/__setup__/specimen.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { fleet } from './__setup__/fleet.ts';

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
describe('far', () => {
    test('only the paired answering engine applies its choices', checkResult);
});
