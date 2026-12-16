import { fleet } from '../__setup__/fleet.ts';

test('yes removes the nearest choice and reapplies the one above',async()=>{
    const {mac,dev,values}=fleet();
    await mac.command('settings','set','timezone','utc','--all');
    await mac.command('settings','set','timezone','paris','--with-machines');
    expect(await values.get('dev','timezone')).toStrictEqual(['paris',true]);
    await dev.command('settings','set','timezone','utc','--on','dev');
    expect((await dev.command('settings','unset','timezone','--on','dev','--yes'))[0]).toBe(0);
    expect(await values.get('dev','timezone')).toStrictEqual(['paris',true]);
    expect((await mac.command('settings','unset','timezone','--with-machines'))[2]).toContain('confirmation.needed');
    expect((await mac.command('settings','unset','timezone','--with-machines','--yes'))[0]).toBe(0);
    expect(await values.get('dev','timezone')).toStrictEqual(['utc',true]);
    expect((await mac.command('settings','levels','timezone'))[1]).not.toContain('"with":');
    await mac.command('settings','unset','timezone','--all','--yes');
    expect(await values.get('dev','timezone')).toStrictEqual(['',false]);
});
