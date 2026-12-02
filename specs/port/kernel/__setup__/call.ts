import type { Door, Kernel } from './ground.ts';
import type { Said } from './said.ts';
import type { DescriptorStep, FolderStep, PathStep, Step } from './steps.ts';

// value: one run of a sequence: the kernel and its door, the folder the run stands in and the descriptor that holds it,
// and what the run has said of its handles.
export type Use = {
    readonly door: Door;
    readonly held: number;
    readonly kernel: Kernel;
    readonly root: string;
    readonly said: Said;
};

function flagsOf(door: Door, flags: readonly string[]): number {
    return flags.reduce((all, flag) => all + Number(Reflect.get(door.constants, flag)), 0);
}

function rootless(real: Awaited<ReturnType<Kernel['boot']['realpath']>>, root: string): unknown {
    return 'value' in real ? { value: real.value.replace(root, '$root') } : real;
}

async function onPath({ kernel, root }: Use, step: PathStep): Promise<unknown> {
    const path = `${root}/${step.path}`;
    switch (step.verb) {
        case 'boot.chmod': {
            return await kernel.boot.chmod(path, step.mode);
        }
        case 'boot.lstat': {
            return await kernel.boot.lstat(path);
        }
        case 'boot.mkdir': {
            return await kernel.boot.mkdir(path, step.mode);
        }
        case 'boot.openExclusive': {
            return await kernel.boot.openExclusive(path, step.mode);
        }
        case 'boot.openFile': {
            return await kernel.boot.openFile(path);
        }
        case 'boot.openFolder': {
            return await kernel.boot.openFolder(path);
        }
        case 'boot.readdir': {
            return await kernel.boot.readdir(path);
        }
        case 'boot.realpath': {
            return rootless(await kernel.boot.realpath(path), root);
        }
        case 'boot.rm': {
            return await kernel.boot.rm(path);
        }
        case 'boot.stat': {
            return await kernel.boot.stat(path);
        }
    }
}

async function onDescriptor(use: Use, step: DescriptorStep): Promise<unknown> {
    const { door, held, kernel, said } = use;
    const fd = said.handleOf(step.fd, held);
    switch (step.verb) {
        case 'close': {
            return await door.close(fd);
        }
        case 'dup': {
            return await door.dup(fd);
        }
        case 'fchmod': {
            return await kernel.boot.fchmod(fd, step.mode);
        }
        case 'flock': {
            return await door.flock(fd, flagsOf(door, step.flags));
        }
        case 'fstat': {
            return await kernel.boot.fstat(fd);
        }
        case 'fsync': {
            return await kernel.boot.fsync(fd);
        }
        case 'read': {
            return await kernel.boot.read(fd, step.count);
        }
        case 'readdir': {
            return await door.readdir(fd);
        }
        case 'write': {
            return await kernel.boot.write(fd, new TextEncoder().encode(step.text), step.at);
        }
    }
}

async function onFolder(use: Use, step: FolderStep): Promise<unknown> {
    const { door, held, said } = use;
    const dir = said.handleOf(step.dir, held);
    switch (step.verb) {
        case 'fchmodat': {
            return await door.fchmodat(dir, step.name, step.mode);
        }
        case 'fstatat': {
            return await door.fstatat(dir, step.name, flagsOf(door, step.flags));
        }
        case 'linkat': {
            return await door.linkat(dir, step.from, step.to);
        }
        case 'mkdirat': {
            return await door.mkdirat(dir, step.name, step.mode);
        }
        case 'openat': {
            return await door.openat(dir, step.name, flagsOf(door, step.flags), step.mode);
        }
        case 'readlinkat': {
            return await door.readlinkat(dir, step.name);
        }
        case 'renameat': {
            return await door.renameat(dir, step.from, step.to, flagsOf(door, step.flags));
        }
        case 'symlinkat': {
            return await door.symlinkat(dir, step.name, step.target);
        }
        case 'unlinkat': {
            return await door.unlinkat(dir, step.name, flagsOf(door, step.flags));
        }
    }
}

// value: a step called on a kernel and its door, each handle it names read as the run has said it.
export async function called(use: Use, step: Step): Promise<unknown> {
    if ('path' in step) {
        return await onPath(use, step);
    }
    return 'fd' in step ? await onDescriptor(use, step) : await onFolder(use, step);
}
