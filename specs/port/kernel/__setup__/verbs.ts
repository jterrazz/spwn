// value: the folders of cases on files and descriptors, the `Hazards` of the Go's files door among them: they run on
// both kernels, the emulated one in every gate and the real one on a marked guest.
export const fileVerbs = [
    'dup',
    'fchmod',
    'flock',
    'fsync',
    'hazards',
    'isatty',
    'linkat',
    'open-file',
    'read',
    'readdir',
    'realpath',
    'renameat',
    'stat',
    'symlinkat',
    'unlinkat',
    'write',
] as const satisfies readonly string[];

// value: the folders of cases on processes: they run on the real kernel alone until the emulated kernel holds
// processes (EMULATE-PROCESS).
export const processVerbs = [
    'getpgid',
    'getpwuid',
    'getsid',
    'kill',
    'spawn',
] as const satisfies readonly string[];
