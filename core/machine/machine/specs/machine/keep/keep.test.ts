import { rebuilding } from '../__setup__/rebuilding.ts';

describe('keep',()=>{
test('only the mark goes, twice, and cleanup can no longer delete the machine',async()=>{
const {ask,host,context,technology}=rebuilding();
const [before]=await host.book.get(context,'dev');
const kept=await ask('keep','Workshop');
expect(kept).toStrictEqual([0,'{"id":"dev","name":"Workshop","state":"stopped","disk":40}\n','']);
expect(await ask('keep','dev')).toStrictEqual(kept);
expect({...before,ephemeral:undefined}).toEqual((await host.book.get(context,'dev'))[0]);
expect((await ask('cleanup','--yes'))[1]).toContain('"deleted":[]');
expect((await ask('cleanup','dev','--yes'))[2]).toContain('machine.kept');
expect((await ask('keep','gone'))[2]).toBe('machine.no-machine: gone');
expect(technology.asked()).toStrictEqual([]);
});
});
