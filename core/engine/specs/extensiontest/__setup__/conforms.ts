import { homeFiles, hostFiles, runAsRoot, runOnMachine } from '../../../../extension/extension.ts';
import type { Grant } from '../../../../extension/extension.ts';
import { Released } from '../../../../extension/machine.ts';
import type { Entry, Home, Machine, Ran, Rooted } from '../../../../extension/machine.ts';
import type { Values } from '../../../../kernel/configuration/configuration.ts';

// value: a machine that answers nothing and notes which grant each reach would need.
export class Probe implements Machine {
    readonly reached: Grant[] = [];

    readonly name = (): string => 'probe';

    readonly run = async (): Promise<Ran> => {
        this.reached.push(runOnMachine);
        return await Promise.resolve({ exit: 127, output: '' });
    };

    readonly entries = async (): Promise<readonly Entry[]> => await Promise.resolve([]);

    readonly home = async (): Promise<Home> => {
        this.reached.push(hostFiles);
        return await Promise.reject(new Error('the probe has no home'));
    };

    readonly configuration = (): Values => new Map();

    readonly engine = (): number => 0;

    readonly guest = (): boolean => false;

    readonly released = (): Released => new Released();

    readonly remember = async (): Promise<void> => {
        await Promise.resolve();
    };

    readonly history = async (): Promise<readonly string[]> => await Promise.resolve([]);

    readonly turnedOn = async (): Promise<boolean> => await Promise.resolve(true);

    readonly turn = async (): Promise<string> => await Promise.resolve('');

    readonly read = async (): Promise<Uint8Array> => {
        this.reached.push(homeFiles);
        return await Promise.reject(new Error('the probe holds no file'));
    };

    readonly remove = async (): Promise<void> => {
        this.reached.push(homeFiles);
        await Promise.reject(new Error('the probe holds no file'));
    };

    readonly installed = async (): Promise<boolean> => {
        this.reached.push(homeFiles);
        return await Promise.reject(new Error('the probe holds no program'));
    };

    readonly root = async (): Promise<Rooted> => {
        this.reached.push(runAsRoot);
        return await Promise.reject(new Error('the probe runs nothing as root'));
    };
}
