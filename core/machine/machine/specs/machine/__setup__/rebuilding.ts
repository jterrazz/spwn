import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { over } from '../../../composition.ts';
import { store, written } from '../../../internal/infrastructure/own/record.ts';
import { owned, pinned } from './owned.ts';

export function rebuilding(running = false, pin = pinned) {
    const shelf = inProcess();
    const technology = new Technology({name:'base',disk:10},{name:'dev',disk:40,running});
    shelf.plant(store.name,'dev',written({id:'dev',name:'Workshop',made:'2026-01-01T00:00:00Z',image:'before',system:'linux',ephemeral:true,network:'nat',host_key:pin}));
    const host=owned(technology,shelf);
    const answers={file:'dev.yaml',free:50_000_000_000,image:'base'};
    host.available=async()=>await Promise.resolve(answers.free);
    const calls=over(host,[],{machinefiles:{
        declared:async (_context,id)=>await Promise.resolve([id==='dev'?answers.file:'','',answers.file!==''] as const),
        resolved:async()=>await Promise.resolve(new Map([['image',JSON.stringify(answers.image)]])),
        follow:async()=>await Promise.reject(new Error('the existing follow must stay')),
    }}).calls;
    const program=new Program({calls,name:'spwn'});
    const context=background();
    const ask=async (...words:string[])=>await program.told(context,['machines',...words]);
    const rebuild=async (name='dev')=>await ask('rebuild',name,'--confirm',name);
    return {answers,ask,calls,context,host,rebuild,shelf,technology};
}
