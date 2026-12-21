import {PageHead, Section} from '@spwn/components/graphite';
import {createContext,useContext,useMemo,useState} from 'react';
import type {ReactElement,ReactNode} from 'react';

import type {Call,Machine,Operation} from '../../../../application/fleet/model.ts';
import {servedOf} from '../../../../application/fleet/read.ts';
import {reviewed} from '../../../../application/fleet/reviewed.ts';
import {placed} from '../../../../application/fleet/viewed.ts';
import type {View} from '../../../../application/fleet/viewed.ts';
import type {Route} from '../../../../application/routes/route.ts';
import {usePage} from '../shell/context.tsx';
import type {PageModule} from '../shell/modules.ts';
import type {Layering} from './held.ts';
import {runningOn} from './read.ts';
import type {Spawn} from './spawning.ts';

export type Creation={
    readonly operation:Operation;
    readonly name?:string;
    readonly done?:true;
    readonly retry?:Spawn;
};

type Journey={
    readonly record:(creation:Creation)=>void;
    readonly jobs:readonly Creation[];
    readonly shown:Layering['shown'];
    readonly view:View;
};

export const JourneyGiven=createContext<Journey|null>(null);

// invariant: a restored operation is information only. No approval or call is restored.
export function useJourneys(pages:readonly PageModule[],view:View,shown:Layering['shown']):readonly [readonly PageModule[],Journey]{
    const [submitted,set]=useState<readonly Creation[]>([]);
    const jobs=new Map<string,Creation>();
    for(const operation of view.operations){
        if(!operation.spawn||!operation.target)continue;
        const previous=jobs.get(operation.target);
        if(!previous||operation.started>=previous.operation.started)jobs.set(operation.target,{operation});
    }
    for(const job of submitted){
        const {target,id}=job.operation;
        const observed=jobs.get(target)?.operation;
        if(!observed||observed.id===id||observed.started<=job.operation.started){
            jobs.set(target,{...job,operation:observed?.id===id?observed:job.operation});
        }
    }
    const record=(creation:Creation):void=>{set(before=>[...before.filter(one=>one.operation.target!==creation.operation.target),creation]);};
    const wrapped=useMemo(()=>pages.map(({Page,routes}:PageModule)=>({
        routes,Page:({route}:{readonly route:Route})=><JourneyPage route={route}><Page route={route}/></JourneyPage>,
    })),[pages]);
    return [wrapped,{jobs:[...jobs.values()],view,shown,record}];
}

function useStep(view:View){
    const {announce,ask,begin,fleet}=usePage();
    const [message,tell]=useState('');
    const [busy,working]=useState(false);
    const run=(call:Call):void=>{
        working(true);
        tell(call.name==='machinefile.apply'?'Reading the current plan…':'');
        begin(async()=>{
            try{
                const act=await reviewed(call,view,fleet);
                if(!act){tell('Reviewed. Nothing to apply. Run checks next.');return;}
                tell('');
                const answer=await ask(act);
                if(!answer)return;
                tell('Waiting for the engine…');
                const result=await fleet.run(act.call,answer);
                announce(result.said);
                tell(result.said);
            }catch(error){
                tell(error instanceof Error?error.message:String(error));
            }finally{working(false);}
        });
    };
    return {busy,message,run};
}

function Setup({machine,journey}:{readonly machine:Machine;readonly journey:Journey}):ReactElement{
    const {view,shown}=journey;
    const {busy,message,run}=useStep(view);
    const {id,power}=machine;
    const file=view.machinefiles?.[id];
    const running=runningOn(view,id);
    const start=():void=>{run({name:'machines.start',inputs:{name:id}});};
    const plan=():void=>{run({name:'machinefile.apply',inputs:{machines:[id]}});};
    const check=():void=>{run({name:'checks.run',inputs:{machine:id}});};
    const choose=():void=>{shown({kind:'machinefile',changing:{machine:id}});};
    return <Section title={'Created · '+machine.name+' · '+power}>
        {running||busy?<p role="status">{running?.label??'Waiting for your answer or the engine…'}</p>:power==='stopped'?<div className="row">
            <span>Start the machine to review changes, apply them and run checks.</span>
            <button type="button" className="btn" onClick={start}>Start machine</button>
        </div>:power==='running'?file?.follows===false?<div className="row">
            <span>No Machinefile selected.</span><button className="btn" type="button" onClick={choose}>Choose Machinefile</button>
        </div>:<div className="row">
            <span>{file?.refused??(file?.plan?.steps.length===0?'No changes in the last plan.':'Review the plan before applying changes. Checks run separately.')}</span>
            <button className="btn" type="button" onClick={plan}>Review plan</button>
            <button className="btn" type="button" onClick={check}>Run checks</button>
        </div>:<p>Waiting for the machine to start or stop.</p>}
        {message?<p role="status">{message}</p>:null}
    </Section>;
}

function Progress({job,journey,machine}:{readonly job:Creation;readonly journey:Journey;readonly machine:Machine|undefined}):ReactNode{
    const {operation,retry,done}=job;
    const {view,shown}=journey;
    const {busy,message,run}=useStep(view);
    const {target,cancellable,label,steps,step,id}=operation;
    const pending=!done&&operation.ended===undefined;
    const failed=operation.ended!==undefined&&['failed','cancelled','interrupted'].includes(operation.state??'');
    const again=retry&&retry.count>0&&!runningOn(view,target)&&(!machine||retry.name!==job.name);
    const cancel=():void=>{run({name:'operations.cancel',inputs:{id}});};
    if(!pending&&!retry&&machine)return null;
    return <Section title={pending?'Creating machine':'Creation'}>
        <div className="row">
        <span role="status">{pending?[label,steps[step]?.name].filter(Boolean).join(' · '):retry?.refusal??operation.said??(failed?'Creation stopped. Review the machine list before retrying.':'Creation finished. Waiting for the machine list.')}</span>
        {pending&&cancellable&&!busy?<button className="btn" type="button" onClick={cancel}>Cancel creation</button>:null}
        {again?<button className="btn" type="button" onClick={()=>{shown({kind:'spawn',spawn:retry});}}>Review retry</button>:null}
        {failed&&!retry&&!machine?<button className="btn" type="button" onClick={()=>{shown({kind:'spawn',spawn:{count:1,device:'',machinefile:'',name:target,request:undefined}});}}>Review retry</button>:null}
        </div>
        {message?<p role="status">{message}</p>:null}
    </Section>;
}

function Disks({view}:{readonly view:View}):ReactNode{
    const {busy,message,run}=useStep(view);
    const disks=servedOf(view.leftovers);
    if(!disks?.length)return null;
    return <Section title="Leftover disks">
        <p>Stopped temporary machines on this Mac. Removing a disk also deletes its machine. Capacity can exceed space freed.</p>
        {disks.map(({machine,review,size})=>{
            const capacity=servedOf(size);
            return <div key={machine} className="row">
                <span>{machine} · {capacity===undefined?'Size unknown':String(capacity)+' GiB capacity'} · {review?'From '+review.origin:'Origin unverified'}</span>
                {review&&!busy?<button className="btn" type="button" onClick={()=>{run({name:'machines.delete',inputs:{name:machine},reviewedDisk:review});}}>Review removal</button>:null}
            </div>;
        })}
        {message?<p role="status">{message}</p>:null}
    </Section>;
}

function JourneyPage({children,route}:{readonly children:ReactNode;readonly route:Route}):ReactNode{
    const journey=useContext(JourneyGiven);
    const {fleet,open}=usePage();
    if(!journey||fleet.source!=='engine')return children;
    const {view,jobs}=journey;
    if(route.page==='machines')return <>
        {jobs.filter(({operation,done,retry})=>retry||(!done&&operation.ended===undefined)).map(({operation})=>
            <button className="lnk" type="button" key={operation.id} onClick={()=>{open({page:'machine',machine:operation.target,tab:'overview'});}}>View creation · {operation.target}</button>)}
        {children}<Disks view={view}/>
    </>;
    if(route.page!=='machine'||route.tab!=='overview')return children;
    const {machine,device}=placed(view,route.machine);
    const job=jobs.find(one=>one.operation.target===route.machine);
    if(device&&!device.local)return children;
    if(!job)return machine?<><details><summary className="lnk">Continue setup</summary><Setup journey={journey} machine={machine}/></details>{children}</>:children;
    return <>
        {!machine?<PageHead title={job.name??route.machine}/>:null}
        <Progress job={job} journey={journey} machine={machine}/>
        {machine&&(job.done||job.operation.ended!==undefined)?<Setup machine={machine} journey={journey}/>:null}
        {machine?children:null}
    </>;
}
