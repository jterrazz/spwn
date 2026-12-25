import type { Fresh } from '../../../kernel/call/call.ts';

// value: how long the list of the machines is worth showing: until an act that makes, changes or drops one, and thirty
// seconds at most, since a guest may stop with no act of Spwn, and each read of it starts a program.
export const fresh: Fresh = {
    after: ['machines.*', 'machinefile.*', 'images.*', 'storage.*', 'memory.reset', 'setup.init'],
    most: 30,
};
