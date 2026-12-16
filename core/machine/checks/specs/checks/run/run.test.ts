import { held } from '../../../../../kernel/failure/failure.ts';
import { first,ground } from '../__setup__/checks.ts';

describe('checks.run',()=>{
test('reads every check as the user and leaves the machine unchanged',async()=>{
 const kit=ground();
 const answer=await kit.run();
 expect(answer).toStrictEqual({machine:'dev',at:first,verdict:{says:'In order',differ:0,unread:0},rows:['filevault','sip'].map(item=>({item,kind:'check',state:'as expected',have:'on',want:'on'}))});
 expect(kit.dev.ran).toStrictEqual(['fdesetup status','csrutil status']);
});
test('only runs the named check alone',async()=>{
 const kit=ground();
 const answer=await kit.run('sip');
 expect([answer.rows.map(row=>row.item),kit.dev.ran]).toStrictEqual([['sip'],['csrutil status']]);
});
test('an undeclared check refuses before reading or saving',async()=>{
 const kit=ground();
 const code=await kit.run('missing').catch((error:unknown)=>held(error)?.mode.code);
 expect([code,kit.dev.ran,(await kit.list()).machines[0]?.at]).toStrictEqual(['checks.no-check',[],undefined]);
});
test('an unreachable machine answers unknown for each check',async()=>{
 const kit=ground();
 const answer=await kit.run(null,kit.away);
 expect([answer.rows.map(row=>row.state),answer.verdict]).toStrictEqual([['unknown','unknown'],{says:'2 not read',differ:0,unread:2}]);
});
});
