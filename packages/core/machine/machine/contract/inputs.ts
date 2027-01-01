import type { InputOf } from '../../../kernel/call/call.ts';

export const fleetInput = {} as const;

export const nameInput = {
    name: { help: 'the machine, by its id or its name', how: 'argument' },
} as const;

export const removeInput = {
    ...nameInput,
    seen: {
        help: 'the mark of the machine, `seen` in what --plan answers: that very machine alone is deleted; a machine gives it with --yes in place of the name',
        how: 'flag',
    },
} as const;

export const startInput = {
    ...nameInput,
    wait: {
        help: 'without room for it, wait until there is; end the command to stop waiting',
        how: 'switch',
    },
    anyway: {
        help: 'start it though the memory of this Mac has no room for it, which may slow this Mac down',
        how: 'switch',
    },
} as const;

export const machineInput = {
    machine: { help: 'the machine, by its id or its name', how: 'argument' },
} as const;

export const createInput = {
    name: {
        help: 'the name of the new machine, as you write it; its id is made from it',
        how: 'argument',
    },
    from: {
        help: 'the Machinefile it is an instance of, by its Library name or a path of the project: its image and size are the defaults, and the machine follows it once made',
        how: 'flag',
        path: true,
    },
    image: {
        help: "the image it is made from, an image of this Mac; the Machinefile's when left out",
        how: 'flag',
    },
    ephemeral: {
        help: 'a throwaway machine: machines cleanup deletes it once stopped',
        how: 'switch',
    },
    cpus: { help: "processors; the Machinefile's, else the image's, when left out", how: 'flag' },
    memory: {
        help: "memory, like 8G; the Machinefile's, else the image's, when left out",
        how: 'flag',
    },
    disk: {
        help: "disk, like 256G, never under the image's; the Machinefile's, else the image's, when left out",
        how: 'flag',
    },
    mount: {
        help: 'folders of your home it shares at each start, by their path from it, apart by commas, like code/app,notes; never the home whole, a link, nor a folder of keys or of Spwn',
        how: 'flag',
    },
    network: {
        help: 'nat, behind this Mac, or bridged, on your network, for a machine running macOS; nat when left out',
        how: 'flag',
    },
    preview: {
        help: 'with --from, the digest of the `spwn machinefile preview` you read, which `spwn machinefile covered` holds the plan to; none with an --image of your own',
        how: 'flag',
    },
    press: {
        help: 'with --preview, which needs it, a word of yours no other create was given; `spwn machinefile covered` is then given it to tell this create from any other',
        how: 'flag',
    },
} as const;

export const editInput = {
    machine: { help: 'the machine, by its id or its name', how: 'argument' },
    name: {
        help: 'its new name, which no other machine holds; its id stays; unchanged when left out',
        how: 'flag',
    },
    cpus: { help: 'processors; unchanged when left out', how: 'flag' },
    memory: { help: 'memory, like 16G; unchanged when left out', how: 'flag' },
    disk: { help: 'disk, like 300G; it only grows', how: 'flag' },
} as const;

export const cleanupInput = {
    machine: { help: 'only this throwaway', how: 'argument-optional' },
} as const;

export const logsInput = {
    machine: { help: 'the machine', how: 'argument' },
    lines: {
        help: 'how many lines from the end, of its console and of what ran it each; 200 when left out, 0 is all',
        how: 'flag',
    },
} as const;

export const copyInput = {
    source: {
        help: 'what is copied: a file or a folder of this Mac, by its path, or of a machine, as <machine>:<path>',
        how: 'argument',
        path: true,
    },
    destination: {
        help: 'where it goes: a path of this Mac or <machine>:<path>; a folder there takes it under its own name',
        how: 'argument',
        path: true,
    },
    overwrite: {
        help: 'replace what is already at the destination, a file or a folder, whole: a folder is never merged into the one there',
        how: 'switch',
    },
} as const;

// value: a command run in a machine: its words, each kept one word, never read by a shell of this Mac.
export const execInput = {
    machine: { help: 'the machine', how: 'argument' },
    command: {
        help: 'the command and its arguments, after --, each one word in the machine',
        held: 'list',
        how: 'words',
    },
} as const;

// value: whether a start waits for room rather than being refused without it.
export function waits({ wait }: Partial<StartInput>): boolean {
    return wait === 'true';
}

export type FleetInput = InputOf<typeof fleetInput>;
export type NameInput = InputOf<typeof nameInput>;
export type StartInput = InputOf<typeof startInput>;
export type MachineInput = InputOf<typeof machineInput>;
export type CreateInput = InputOf<typeof createInput>;
export type EditInput = InputOf<typeof editInput>;
export type CleanupInput = InputOf<typeof cleanupInput>;
export type LogsInput = InputOf<typeof logsInput>;
export type CopyInput = InputOf<typeof copyInput>;
export type ExecInput = InputOf<typeof execInput>;
