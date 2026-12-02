// value: the folders of cases on files, descriptors and the account, the `Hazards` of the Go's files door among them:
// they run on both kernels, the emulated one in every gate and the real one on a marked guest.
export const fileVerbs = [
    'boot',
    'door',
    'dup',
    'fchmod',
    'flock',
    'fsync',
    'getpwuid',
    'hazards',
    'isatty',
    'linkat',
    'open-file',
    'pipe',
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
    'getsid',
    'kill',
    'spawn',
] as const satisfies readonly string[];
