import type { Grounds } from '@spwn/core';
import type { Local } from '@spwn/core/engine/system/contract';
import { unread } from '@spwn/primitives/library';

type Kernel = Grounds['kernel'];
type System = Grounds['system'];

// value: the home of the account as the engine opened it once: its path, and its door when first asked.
type Home = {
    readonly files: Local['files'] extends (root: string) => infer D ? () => D : never;
    readonly path: string;
};

// invariant: the grounds of the shipped core are the composition root's alone: the kernel and the system it made, the
// folders of the program's data and state, this very program, the home the engine opened once, the folder it runs in as
// the project, each folder opened through the one door of the system opened for the state, the guest programs this
// build ships, as they were handed, whether it runs on a Mac, This Mac a machine of the fleet then, the program that asks
// the owner the rights of an administrator when a face names one, the folder the values
// of the settings are kept in when it is not the project, what the program composes beside the core with the stores
// it keeps, and how a read of the Library is refused. The account
// a share is held to is the home the system's list of users gives the engine's account, read through the same door
// each time the home is opened, so a HOME set above it shares nothing of it.
export function grounded(
    local: Pick<Local, 'account' | 'files' | 'wait'>,
    given: {
        readonly askpass?: string;
        readonly beside?: NonNullable<Grounds['beside']>;
        readonly folders?: NonNullable<Grounds['folders']>;
        readonly data: string;
        readonly guests: NonNullable<Grounds['guests']>;
        readonly home: Home;
        readonly kernel: Kernel;
        readonly lists?: NonNullable<Grounds['lists']>;
        readonly mac: boolean;
        readonly project: Grounds['project'];
        readonly settings?: NonNullable<Grounds['settings']>;
        readonly state: string;
        readonly stores?: NonNullable<Grounds['stores']>;
        readonly system: System;
    },
): Grounds {
    const folder = async (root: string): ReturnType<Local['files']> => await local.files(root);
    return {
        ...(given.askpass === undefined ? {} : { askpass: given.askpass }),
        ...(given.beside === undefined ? {} : { beside: given.beside }),
        ...(given.folders === undefined ? {} : { folders: given.folders }),
        data: given.data,
        folder,
        guests: given.guests,
        home: {
            homed: async () => ({
                account: await local.account(),
                files: await given.home.files(),
                path: given.home.path,
            }),
            path: given.home.path,
        },
        hosting: {
            now: () => given.kernel.clock.now(),
            on: process.platform === 'darwin' ? 'darwin' : 'linux',
            pace: async (ms, cancelled) => {
                await local.wait(ms, cancelled);
            },
            wait: async (ms, cancelled) => {
                await local.wait(ms, cancelled);
            },
        },
        kernel: given.kernel,
        ...(given.lists === undefined ? {} : { lists: given.lists }),
        mac: given.mac,
        project: given.project,
        self: given.kernel.self.executable,
        ...(given.settings === undefined ? {} : { settings: given.settings }),
        state: given.state,
        ...(given.stores === undefined ? {} : { stores: given.stores }),
        system: given.system,
        unread,
    };
}
