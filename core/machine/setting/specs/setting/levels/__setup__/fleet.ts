import { newMachine } from '../../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { thisMac } from '../../../../../../extension/machine.ts';
import { inProcess } from '../../../../../../kernel/record/process.ts';
import { over } from '../../../../composition.ts';
import { awake } from '../../__setup__/proofs.ts';
import { Store } from '../../__setup__/shelf.adapter.ts';

export function fleet(guest='dev'){
    const values=new Store({name:'timezone',values:['utc','paris']},{name:'private',values:[],hidden:true});
    const memory=inProcess();
    const stopped=new Set<string>();
    const files=new Map<string,string>();
    const part=over(values,values,undefined,[awake],{
        memory,
        names:async()=>await Promise.resolve([thisMac,guest,'lab']),
        born:async(_context,name)=>await Promise.resolve(name),
        stopped:async(_context,name)=>await Promise.resolve(stopped.has(name)),
        wanted:async(_context,name)=>await Promise.resolve(files.get(name)??''),
        open:extension=>async(_context,name)=>await Promise.resolve(newMachine(name,extension)),
    });
    const mac=newMachine(thisMac,part);
    const dev=newMachine(guest,part);
    return {mac,dev,values,stopped,files,memory};
}
