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

// value: the folders of cases on processes and sockets: they run on both kernels as the files' do, and on the real
// one in a process of its own when a case says its environment.
export const processVerbs = [
    'dial',
    'getpgid',
    'getsid',
    'kill',
    'listen',
    'spawn',
] as const satisfies readonly string[];
