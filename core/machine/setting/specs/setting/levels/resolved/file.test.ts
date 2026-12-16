import { fleet } from '../__setup__/fleet.ts';

test('a Machinefile wins before its plan lands and stays untouched',async()=>{
    const {mac,files,values}=fleet();
    files.set('dev','{"timezone":"paris"}');
    await mac.command('settings','set','timezone','utc','--all');
    expect(await values.get('dev','timezone')).toStrictEqual(['',false]);
    expect((await mac.command('settings','levels','timezone'))[1]).toContain('"resolved":"paris"');
});
