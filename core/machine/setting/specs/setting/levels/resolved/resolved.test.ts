import { resolve } from '../../../../internal/domain/level.ts';

test('nearest wins after setting or removing any one level', () => {
    for(let bits=0;bits<16;bits+=1){
        const [machine,device,withMachines,all]=['machine','device','with','all'].map((v,i)=> (bits & (1<<i))===0?undefined:v);
        for(const host of [true,false]){
            const local=host?device:machine;
            const expected=local??withMachines??all;
            expect(resolve({machine,device,withMachines,all,host})).toStrictEqual({
                resolved:expected,from:local!==undefined?'machine':withMachines!==undefined?'device-with':all!==undefined?'all':'none'
            });
        }
    }
});
