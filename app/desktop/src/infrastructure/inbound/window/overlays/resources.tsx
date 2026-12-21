import {useEffect,useState} from 'react';
import type {ReactElement} from 'react';

import type { CreationDefaults } from '../../../../application/fleet/gateway.ts';
import type {LibraryEntry} from '../../../../application/fleet/model.ts';
import {servedOf} from '../../../../application/fleet/read.ts';
import type {Spawning} from './spawn.tsx';

const fields=[['image','Image'],['cpus','CPUs'],['memory','Memory'],['disk','Disk']] as const;

export function Resources({entry,sheet}:{readonly entry:LibraryEntry;readonly sheet:Spawning}):ReactElement{
    const [read,setRead]=useState<CreationDefaults>({});
    const {change,defaults,spawn,view}=sheet;
    useEffect(()=>{
        if(entry.kind!=='machinefile')return;
        return defaults?.(entry.id)(answer=>{if(answer.kind==='read') setRead(answer.value);});
    },[entry,defaults]);
    const known:CreationDefaults={...read};
    const memory=servedOf(entry.memory);
    const disk=servedOf(entry.disk);
    if(memory!==undefined)known.memory=String(memory)+'G';
    if(disk!==undefined)known.disk=String(disk)+'G';
    if(entry.kind==='image')known.image=entry.id.split('/').at(-1)??entry.id;
    const values={...known,...spawn.options};
    const image=view.images?.find(one=>one.name===values.image);
    const download=image===undefined?'Download unknown':image.state==='absent'?'Download needed · size unknown':image.state==='fetching'?'Downloading':'On this Mac';
    return <div className="fld">
        <b>{values.image??'Image unknown'} · {download}</b>
        <span>{values.cpus??'Default'} CPU · {values.memory??'Default'} memory · {values.disk??'Default'} disk</span>
        {sheet.source==='engine'?<details>
            <summary className="lnk">Edit image and size</summary>
            <div className="frow">{fields.map(([key,label])=><label className="fld" key={key}>
                <span>{label}</span>
                <input value={spawn.options?.[key]??''} placeholder={known[key]??'Default'} onChange={event=>{
                    const options={...spawn.options};
                    const typed=event.target.value;
                    if(typed)options[key]=key==='memory'||key==='disk'?typed.toUpperCase():typed;
                    else delete options[key];
                    change({...spawn,options});
                }} />
            </label>)}</div>
            <span className="hint">Leave blank for defaults. Use sizes like 8G or 256G.</span>
        </details>:null}
    </div>;
}
