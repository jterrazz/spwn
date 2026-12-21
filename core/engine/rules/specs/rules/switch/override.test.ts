import { setup } from '../__setup__/calls.ts';

describe('machine switches', () => {
    test('a guest choice survives rename and does not change the fleet or a replacement', async () => {
        // Given - two machines inherit an enabled rule
        const ids = new Map([['lab','lab@first'],['second','other@first']]);
        const {call} = setup(undefined, async (_context, machine) => ids.get(machine) ?? '');
        await call('rules.enable',{rule:'difference'});
        const result = await call('rules.choose',{rule:'difference',machine:'lab',choice:'off'},true);

        // Then - the choice follows only the creation that was named
        expect(result).toMatchObject({on:false,inherited:false});
        ids.set('renamed','lab@first');
        ids.set('lab','lab@second');
        for (const [machine,on] of [['second',true],['lab',true],['renamed',false]] as const) {
            const listed = await call('rules.list',{machine});
            expect(listed).toMatchObject({rules:expect.arrayContaining([expect.objectContaining({id:'difference',on,inherited:on})])});
        }
        expect(await call('rules.choose',{rule:'difference',machine:'renamed',choice:'inherit'},true)).toMatchObject({on:true,inherited:true});
    });

    test.each(['old-benches','images'])('a global %s approval never becomes guest consent', async rule => {
        // Given - an explicit host switch
        const {call} = setup(undefined,async ()=>'lab@first');
        await call('rules.enable',{rule},true);

        // Then - the guest cannot inherit or enable automatic deletion
        expect(await call('rules.list',{machine:'lab'})).toMatchObject({rules:expect.arrayContaining([expect.objectContaining({id:rule,on:false,caveat:expect.any(String)})])});
        expect(await call('rules.choose',{rule,machine:'lab',choice:'on'},true)).toBe('rules.unknown');
    });
});
