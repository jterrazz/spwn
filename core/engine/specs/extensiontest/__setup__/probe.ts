import type { Grant } from '../../../../extension/extension.ts';
import {
    homeFiles,
    hostFiles,
    keepRunning,
    runAsRoot,
    runOnMachine,
} from '../../../../extension/extension.ts';
import type { Machine } from '../../../../extension/machine.ts';

// value: a machine that answers nothing and notes which grant each reach would need.
export function probe(): { readonly machine: Machine; readonly reached: Grant[] } {
    const reached: Grant[] = [];
    const machine: Machine = {
        address: async () => {
            reached.push(runOnMachine);
            return await Promise.resolve('');
        },
        configuration: () => new Map(),
        engine: () => 0,
        entries: async () => await Promise.resolve([]),
        facts: () => ({ arch: '', distro: '', like: [], role: 'host', system: '', version: '' }),
        guest: () => false,
        history: async () => await Promise.resolve([]),
        home: async () => {
            reached.push(hostFiles);
            return await Promise.reject(new Error('the probe has no home'));
        },
        installed: async () => {
            reached.push(homeFiles);
            return await Promise.reject(new Error('the probe holds no program'));
        },
        installedEach: async () => {
            reached.push(homeFiles);
            return await Promise.reject(new Error('the probe holds no program'));
        },
        name: () => 'probe',
        mark: () => '',
        now: () => '1970-01-01T00:00:00.000Z',
        read: async () => {
            reached.push(homeFiles);
            return await Promise.reject(new Error('the probe holds no file'));
        },
        readEach: async () => {
            reached.push(homeFiles);
            return await Promise.reject(new Error('the probe holds no file'));
        },
        remember: async () => {
            await Promise.resolve();
        },
        remove: async () => {
            reached.push(homeFiles);
            await Promise.reject(new Error('the probe holds no file'));
        },
        root: async () => {
            reached.push(runAsRoot);
            return await Promise.reject(new Error('the probe runs nothing as root'));
        },
        run: async () => {
            reached.push(runOnMachine);
            return await Promise.resolve({ exit: 127, output: '' });
        },
        runGiven: async () => {
            reached.push(runOnMachine);
            return await Promise.resolve({ exit: 127, output: '' });
        },
        turn: async () => await Promise.resolve(''),
        fileNaming: async () => await Promise.resolve(''),
        turnedHere: async () => await Promise.resolve(true),
        turnedOn: async () => await Promise.resolve(true),
        upheld: async () => {
            reached.push(keepRunning);
            return await Promise.resolve({ asked: true, next: '', runs: true, why: '', word: '' });
        },
    };
    return { machine, reached };
}
