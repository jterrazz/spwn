// value: the reads that plan a whole file on the machine they name, by their calls: each asks that machine all a plan
// asks it, whatever it answers with.
export const planning: ReadonlySet<string> = new Set([
    'machinefile.plan',
    'machinefile.diff',
    'machinefile.list',
    'machinefile.validate',
]);
