import { first,ground,later } from '../__setup__/checks.ts';

describe('checks.list',()=>{
test('a later list preserves the run and its time without another read',async()=>{
 const kit=ground();
 const answer=await kit.run();
 kit.advance();
 const fleet=await kit.list();
 expect(fleet.at).toBe(later);
 expect(fleet.machines[0]).toStrictEqual({...answer,device:'mini',machinefile:'dev.yaml',observed:{filevault:first,sip:first}});
 expect(kit.dev.ran).toHaveLength(2);
});
test('memory.reset empties the observations',async()=>{
 const kit=ground();
 await kit.run();
 expect(await kit.reset()).toStrictEqual({emptied:['checks.last']});
 const machine=(await kit.list()).machines[0];
 expect(machine?.rows).toStrictEqual([]);
 expect(machine).not.toHaveProperty('at');
});
test('only replaces one observation and counts the combined rows again',async()=>{
 const kit=ground();
 await kit.run();
 kit.advance();
 await kit.run('sip',kit.dev.unplug());
 const machine=(await kit.list()).machines[0];
 expect([machine?.at,machine?.observed,machine?.rows.map(row=>row.state),machine?.verdict]).toStrictEqual([later,{filevault:first,sip:later},['as expected','unknown'],{says:'1 not read',differ:0,unread:1}]);
});
});
