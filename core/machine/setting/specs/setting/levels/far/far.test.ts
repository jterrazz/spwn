import { fleet } from '../__setup__/fleet.ts';

test('each answering engine owns only its own choices and machines',async()=>{
    const here=fleet();
    const there=fleet('other');
    expect((await there.mac.command('settings','set','timezone','utc','--all'))[0]).toBe(0);
    expect((await there.mac.command('settings','levels'))[1]).toContain('"machine":"other"');
    expect(await here.values.get('dev','timezone')).toStrictEqual(['',false]);
    expect((await here.mac.command('settings','levels'))[1]).not.toContain('"all":');
});
