import type { Fresh } from '../../../kernel/call/call.ts';

// value: how long the list of the machines is worth showing: until an act that makes, changes or drops one, or
// until a look at the files of the guests finds one changed outside Spwn. A minute at most is the net under it, as
// often as the beat, since each read starts a program.
export const fresh: Fresh = {
    after: ['machines.*', 'machinefile.*', 'images.*', 'storage.*', 'memory.reset', 'setup.init'],
    most: 60,
};
