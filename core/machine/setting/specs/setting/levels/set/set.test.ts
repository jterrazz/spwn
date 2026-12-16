import { background } from '../../../../../../kernel/confirmation/context.ts';
import { fleet } from '../__setup__/fleet.ts';

test('the choice survives a stopped machine, is shown as pending, and is applied at its next watched refresh',async()=>{
    const {mac,dev,stopped,values,memory}=fleet();
    stopped.add('dev');
    const before:boolean[]=[];
    const write=values.set;
    Object.assign(values,{set:async(...args:Parameters<typeof write>)=>{
        before.push((await memory.list(background(),'setting.levels')).length>0);
        await write(...args);
    }});
    const [exit,answer]=await mac.command('settings','set','timezone','utc','--all');
    expect(exit).toBe(0);
    expect(before).toStrictEqual([true,true]);
    expect(JSON.parse(answer).machines).toStrictEqual([{machine:'This Mac',status:'set'},{machine:'dev',status:'not reached'},{machine:'lab',status:'set'}]);
    expect(await values.get('dev','timezone')).toStrictEqual(['',false]);
    stopped.clear();
    expect((await mac.command('settings','levels'))[1]).toContain('"pending":true');
    expect((await dev.command('settings','refresh','timezone','--on','dev'))[0]).toBe(0);
    expect(await values.get('dev','timezone')).toStrictEqual(['utc',true]);
    expect((await mac.command('settings','levels'))[1]).not.toContain('"pending":true');
});

test('bad scopes, hidden values, admin steps and invalid choices never land',async()=>{
    const {mac,dev}=fleet();
    for(const flag of ['--all','--with-machines']){
        expect((await dev.command('settings','set','timezone','utc','--on','dev',flag))[2]).toContain('setting.bad-level');
    }
    for(const [name='',value='',code=''] of [['private','opaque','setting.bad-level'],['awake','on','settings.admin-step'],['timezone','invalid','settings.bad-value']]){
        expect((await mac.command('settings','set',name,value,'--all'))[2]).toContain(code);
    }
    expect((await mac.command('settings','levels'))[1]).not.toContain('"all":');
});
