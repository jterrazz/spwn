// value: one verb a sequence calls: its name and its arguments, each a name under the run's folder, a handle (the folder
// held, 0, or the n-th descriptor the sequence opened), a mode, a set of flags by their names, or a count.
export type Step =
    | {
          readonly verb: 'boot.chmod' | 'boot.mkdir' | 'boot.openExclusive';
          readonly mode: number;
          readonly path: string;
      }
    | { readonly verb: 'close' | 'dup' | 'fstat' | 'fsync' | 'readdir'; readonly fd: number }
    | { readonly verb: 'fchmod'; readonly fd: number; readonly mode: number }
    | {
          readonly verb: 'fchmodat' | 'mkdirat';
          readonly dir: number;
          readonly mode: number;
          readonly name: string;
      }
    | { readonly verb: 'flock'; readonly fd: number; readonly flags: readonly string[] }
    | {
          readonly verb: 'fstatat' | 'unlinkat';
          readonly dir: number;
          readonly flags: readonly string[];
          readonly name: string;
      }
    | { readonly verb: 'linkat'; readonly dir: number; readonly from: string; readonly to: string }
    | {
          readonly verb: 'openat';
          readonly dir: number;
          readonly flags: readonly string[];
          readonly mode: number;
          readonly name: string;
      }
    | { readonly verb: 'read'; readonly count: number; readonly fd: number }
    | { readonly verb: 'readlinkat'; readonly dir: number; readonly name: string }
    | {
          readonly verb: 'renameat';
          readonly dir: number;
          readonly flags: readonly string[];
          readonly from: string;
          readonly to: string;
      }
    | {
          readonly verb: 'symlinkat';
          readonly dir: number;
          readonly name: string;
          readonly target: string;
      }
    | { readonly verb: 'write'; readonly at: number; readonly fd: number; readonly text: string }
    | {
          readonly verb:
              | 'boot.lstat'
              | 'boot.openFile'
              | 'boot.openFolder'
              | 'boot.readdir'
              | 'boot.realpath'
              | 'boot.rm'
              | 'boot.stat';
          readonly path: string;
      };

// value: the steps that name a path from the run's folder, those that act on a descriptor, and those that name a file
// in a folder held.
export type PathStep = Extract<Step, { readonly path: string }>;
export type DescriptorStep = Extract<Step, { readonly fd: number }>;
export type FolderStep = Extract<Step, { readonly dir: number }>;

// value: whether a step opens a descriptor the sequence may use afterwards.
export function opens(step: Step): boolean {
    return step.verb === 'openat' || step.verb === 'dup' || step.verb.startsWith('boot.open');
}
