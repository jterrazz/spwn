import type { Lockdown, Share } from '../../contract/hypervisor.ts';

// value: a start onto the network once its interface is read and its run counted.
export type Bridging = {
    readonly onto: string;
    readonly run: number;
    readonly shares: readonly Share[];
};

// value: a private boot asked: what is told as it begins, the lockdown it runs, and where the guest boots next, empty
// for behind the Mac.
export type Private = {
    readonly booting: () => void;
    readonly lockdown: Lockdown;
    readonly onto: string;
    readonly shares: readonly Share[];
};
