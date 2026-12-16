import { settled } from '@spwn/test/double';
import { compose } from '../../../engine/rules/composition.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { fake } from '../../../machine/hypervisor/specs/__setup__/fake.ts';
import { Technology } from '../../../machine/hypervisor/specs/__setup__/technology.adapter.ts';
import { own, reclaimable } from '../../../machine/image/composition.ts';
import { bookOn, pinned } from '../../../machine/image/specs/image/__setup__/images.ts';
import { fleet, released } from '../__setup__/machines.ts';

const context=background();
const id='macos';

async function setup(){
const {shelf}=await fleet([]);
const technology=new Technology();
technology.registry(pinned,'macos');
const opened=fake(technology);
const given={builds:{},recipes:undefined,shelf,clock:()=>new Date(2026,11,1),open:async()=>await Promise.resolve(opened)};
const update=own(given).find(one=>one.meta().name==='images.update');
if(!update){throw new Error('missing update');}
await update.invoke(context,'{"image":"macos"}');
const state=async()=>{
const [entry]=await bookOn(shelf).get(context,id);
return [(await opened.guests(context)).map(one=>one.name),entry?.name];
};
const sunday=async(day:number)=>{
const reclaim=reclaimable(given);
const rules=compose(shelf,{lines:async()=>await Promise.resolve([]),keep:async()=>undefined});
await rules.calls.find(one=>one.meta().name==='rules.enable')?.invoke(context,'{"rule":"images"}');
return await rules.actions.night(context,{
at:new Date(2026,11,day,3),host:true,hour:async()=>undefined,creation:async()=>await Promise.resolve('this-mac'),
differs:async()=>false,security:async()=>undefined,alone:()=>()=>undefined,
machines:async()=>await Promise.resolve([]),images:async()=>await reclaim.candidates(context),
free:async(image)=>{await reclaim.free(context,image);},remove:async()=>undefined,
}).then(()=>'',(error:Error)=>error.message);
};
return {state,opened,sunday,given};
}

async function interrupted(){
const {state,opened,sunday}=await setup();
const erase=opened.delete.bind(opened);
Object.assign(opened,{delete:async(...args:Parameters<typeof erase>)=>{
await erase(...args);
throw new Error('interrupted after guest removal');
}});
const failed=await sunday(6);
Object.assign(opened,{delete:erase});
const absent=await state();
const gap=await sunday(13);
await opened.fetch(context,id,pinned);
const first=await sunday(20);
const before=await state();
const later=await sunday(27);
const kept=[[id],id];
expect([absent,before,await state()]).toStrictEqual([[[],id],kept,kept]);
expect([failed,gap,first,later].every(message=>message.includes('manual'))).toBe(true);
}

async function replaced(){
const {state,opened,sunday}=await setup();
await opened.delete(context,id);
await opened.fetch(context,id,pinned);
const first=await sunday(6);
const before=await state();
const later=await sunday(13);
const kept=[[id],id];
expect([before,await state()]).toStrictEqual([kept,kept]);
expect([first,later].every(message=>message.includes('manual'))).toBe(true);
}

async function positive(){
const {state,sunday}=await setup();
expect([await state(),await sunday(6),await state()]).toStrictEqual([[[id],id],'',[[],undefined]]);
}

afterEach(settled);
describe('reclamation',()=>{
afterEach(released);
test('a failed Sunday removal withdraws permission before the guest disappears',interrupted);
test('a replacement between Sundays never inherits permission',replaced);
test('an unused stopped image from a successful fetch is freed',positive);
});
