import type { Transport } from '../engine/watched.ts';

// value: what the engine says each act would do on this Mac, before its question.
const PLANS: Readonly<Record<string, readonly string[]>> = {
    'accounts.sign-out': [
        'sign gh out on This Mac',
        'its tools ask for a sign-in the next time they need GitHub',
    ],
    'devices.forget': [
        'forget the way from this Mac to this device',
        'SSH access is unchanged, on both sides',
    ],
    'extensions.off': [
        'its pages, calls, jobs and checks stop on This Mac, and on no other machine',
        'it lets go of what it keeps alive there; nothing it holds is deleted',
    ],
    'extensions.on': ['its pages, calls, jobs and checks come back on This Mac'],
    'extensions.unset': ['storage goes back to the default on This Mac: on'],
    'plugins.update': ['git: update git (2.51.2) with apt for git, as root'],
    'ports.unshare': ['Stop the link of port 3000', 'Leave the program that listens there running'],
    'servers.enable': [
        'Mark This Mac as a server',
        'Ask it no check: whether it answers is all Spwn says of it',
    ],
    'storage.free': [
        'Empty ~/.cache on This Mac: 2.2 GB',
        'Keep everything else in the home, and stop nothing',
    ],
    'storage.move': [
        'Copy .npm to .npm-store in the home of This Mac: 1.2 GB',
        'Check each file at .npm-store, then delete .npm',
        'Keep everything else in the home, and stop nothing',
    ],
};

// value: what a Mac with nothing under way answers.
export const IDLE = {
    'machinefile.list': { files: [] },
    'needs.list': { needs: [] },
    'operations.list': { operations: [] },
    'settings.levels': { settings: [] },
} as const;

// value: the plan of an act of this Mac, or how one of its extensions stands: on, by default.
export function plannedOf(
    call: string,
    input: Readonly<Record<string, unknown>>,
    word: Parameters<Transport>[3],
): object | undefined {
    if (call === 'extensions.state') {
        const one = {
            choices: { default: 'on' },
            from: 'default',
            name: input.extension,
            state: 'on',
        };
        return {
            extensions: [one],
            file: '',
            machine: 'This Mac',
            stopped: false,
            unread: [],
        };
    }
    const steps = word?.planned === true ? PLANS[call] : undefined;
    return steps && { seen: '0123456789abcdef', steps, writes: [] };
}
