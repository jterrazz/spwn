// value: one computer of the demo, a device (`host`) or a virtual machine on one (data.js `M`).
export type Raw = {
    readonly addr: string;
    readonly agent?: 'ok' | 'silent';
    readonly color?: string;
    readonly cpu: number;
    readonly cpus: number;
    readonly disk: number;
    readonly host?: string;
    readonly ip?: string;
    readonly kind: 'host' | 'vm';
    readonly life?: 'always on' | 'kept' | 'temporary';
    readonly local?: number;
    readonly mem: number;
    readonly mf: string;
    readonly model?: string;
    readonly name?: string;
    readonly purpose: string;
    readonly reach?: 'away' | 'ok';
    readonly sys: 'linux' | 'macos';
    readonly sysmem?: number;
    readonly up: null | string;
    readonly user: string;
    readonly ver?: string;
    readonly vm?: string;
};

// value: one Machinefile of the Library, as the demo writes it (data.js `MF`).
export type RawFile = {
    readonly acc: readonly (readonly [string, string])[];
    readonly d: string;
    readonly dirs: readonly string[];
    readonly disk: number;
    readonly file: string;
    readonly guard: readonly string[];
    readonly ic: string;
    readonly id: string;
    readonly launch?: number;
    readonly lic?: string;
    readonly life?: 'always on' | 'kept' | 'temporary';
    readonly mem: number;
    readonly n: string;
    readonly progs: readonly (readonly [string, string])[];
    readonly ship?: number;
    readonly sys: 'linux' | 'macos';
    readonly tags: readonly string[];
    readonly work?: readonly (readonly [string, string, string, string])[];
};

// value: one extension and its values at each level, as the demo writes them (data.js `EXT`).
export type RawExtension = {
    readonly all?: string;
    readonly here?: Readonly<Record<string, string>>;
    readonly hostOnly?: number;
    readonly hosts?: Readonly<Record<string, string>>;
    readonly ic: string;
    readonly id: string;
    readonly name: string;
    readonly tab?: string;
};

// value: an instant of the demo, said from its clock or from last night's 03:00, and its distance from it.
export type When = readonly [from: 'night' | 'now', by: number];

export type RawRule = {
    readonly k: 'Blocks' | 'Reports' | 'Takes action';
    readonly last: null | { readonly n: number; readonly retried?: number; readonly t: When };
    readonly on: number;
    readonly s: string;
};

export type RawEntry = {
    readonly d: number;
    readonly night?: number;
    readonly res?: 'retried';
    readonly rule?: number;
    readonly t: When;
    readonly what: string;
    readonly where: string;
    readonly who: string;
};
