import { Memory } from '../../../../../engine/memory/internal/application/memory.ts';
import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { ask,Router } from '../../../../../kernel/call/call.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { judging } from '../../../../overview/composition.ts';
import { expecting,library } from '../../../../overview/specs/overview/__setup__/library.ts';
import { compose, listing, store } from '../../../composition.ts';
import { list,run } from '../../../contract/checks.ts';

export const first='2026-12-16T00:00:00.000Z';
export const later='2026-12-16T00:30:00.000Z';
export const context=background();

export function ground(){
 const shelf=inProcess();
 const memory=new Memory([store],shelf);
 let at=first;
 const given={
 shelf, clock:()=>new Date(at),
 creation:async (_context:unknown,name:string)=>await Promise.resolve(name),
 file:async()=>await Promise.resolve('dev.yaml'),
 };
 const judges=judging({...library(),declared:expecting({filevault:'on',sip:'on'})});
 const part=compose({...given,judges});
 const dev=newMachine('dev',part).answer('FileVault is On.\n',0,'fdesetup','status').answer('System Integrity Protection status: enabled.\n',0,'csrutil','status');
 const away=newMachine('away',part).unplug();
 const fleet=new Router();
 fleet.list(listing({...given,names:async()=>await Promise.resolve(['dev','away','new']), device:async()=>await Promise.resolve('mini')}));
 return {
 dev,away,
 advance:()=>{at=later;},
 reset:async()=>await memory.reset(context,{fresh:''}),
 list:async()=>await ask(context,fleet,list,{}),
 run:async (only:string|null=null,machine=dev)=>{
 const router=new Router();
 for(const call of part.calls??[]){router.list(call(machine));}
 return await ask(context,router,run,{only});
 },
 };
}
