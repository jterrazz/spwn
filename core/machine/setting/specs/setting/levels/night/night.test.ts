import { withheld } from '../../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../../kernel/confirmation/context.ts';
import { fleet } from '../__setup__/fleet.ts';

test('no unwatched level or retry',async()=>{
    const {mac}=fleet();
    mac.commandContext=withheld(background());
    expect((await mac.command('settings','set','timezone','utc','--all'))[2]).toContain('setting.level-unwatched');
    expect((await mac.command('settings','refresh','timezone'))[2]).toContain('setting.level-unwatched');
    expect((await mac.command('settings','levels','timezone'))[1]).not.toContain('"all":');
});
