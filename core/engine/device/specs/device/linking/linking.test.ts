import { given, withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { compose } from '../../../composition.ts';
import { presenting } from '../../../contract/presented.ts';
import { clock, now } from '../__setup__/fake.ts';
import { device } from '../__setup__/lines.ts';
import { ask, asked, code, list, newMac, paired } from '../__setup__/mac.ts';

const link = 'devices.link';
const reach = 'devices.reach';
const name = 'mini';
const target = 'mini.tail.example';
const context = given(background());

function setup() {
 const mac = newMac();
 const calls:string[]=[];
 const state = {target, online:true};
 const reopen = () => ({...mac,brick:compose({...mac,clock, target:async()=>await Promise.resolve(state.target), connect:async (_context,host)=>{
 calls.push(host);
 if(!state.online) throw new Error('private diagnostic');
 return await Promise.resolve('dev');
 }})});
 return {calls,state,reopen,here:reopen()};
}

describe('linking',()=>{
 test('the preference gates every attempt, including a stored address', async()=>{
 const {calls,here,state}=setup();
 for(const host of ['', '-oProxyCommand=x','user@host','box.local\n','a..b','abc;true','ssh://box','a'.repeat(64)]){
 state.target=host;
 expect(code((await asked(here,link,{name})).error)).toBe(host===''?'device.door-closed':'device.bad-target');
 }
 expect(calls).toStrictEqual([]);
 state.target=target;
 expect((await asked(here,link,{name})).out).toStrictEqual({name,target});
 state.target='other.local';
 expect(code((await asked(here,reach,{device:name})).error)).toBe('device.door-closed');
 state.target='';
 expect(code((await asked(here,reach,{device:name})).error)).toBe('device.door-closed');
 expect(calls).toStrictEqual([target]);
 });

 test('Try now dials once after restart, retains no diagnostics or build and forget removes the address',async()=>{
 const {here,calls,reopen,state}=setup();
 state.online=false;
 expect(code((await asked(here,link,{name})).error)).toBe('device.unreached');
 expect(await here.shelf.all(context)).toHaveLength(0);
 state.online=true;
 await asked(here,link,{name});
 const again=reopen();
 expect((await list(again)).linked).toStrictEqual([{name,target}]);
 expect(code((await asked(again,link,{name})).error)).toBe('device.duplicate');
 const at=now.toISOString();
 expect((await asked(again,reach,{device:name})).out).toStrictEqual({name,at,answers:true,build:'dev'});
 state.online=false;
 expect((await asked(again,reach,{device:name})).out).toStrictEqual({name,at,answers:false,says:'Open Spwn on the other Mac and check SSH access.'});
 expect(calls).toStrictEqual([target,target,target,target]);
 expect((await again.shelf.all(context)).map(row=>JSON.parse(new TextDecoder().decode(row.document)))).toStrictEqual([{kind:'device-address',name,target}]);
 expect((await asked(again,'devices.forget',{device:name})).out).toStrictEqual({name});
 expect(code((await asked(again,reach,{device:name})).error)).toBe('device.unknown');
 });

 test('only a local attended link can add a new name',async()=>{
 const {here,calls}=setup();
 const phone=device();
 await paired(here,'phone',phone);
 expect(code((await asked(here,reach,{device:'phone'})).error)).toBe('device.unaddressed');
 expect(code((await asked(here,link,{name:'phone'})).error)).toBe('device.duplicate');
 expect(code((await asked(here,link,{name:'Bad'})).error)).toBe('device.bad-name');
 expect(code((await ask(here.brick.calls,withheld(context),link,{name})).error)).toBe('device.unattended');
 for(const call of [link,reach]){
 expect(code((await ask(here.brick.door(here.brick.calls),presenting(context,phone),call,call===link?{name}:{device:name})).error)).toBe('device.here-only');
 }
 expect(calls).toStrictEqual([]);
 });
});
