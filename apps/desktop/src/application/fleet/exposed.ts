import type { Served } from './read.ts';

// value: one part of what a disk holds, by its name, in GB.
export type StoragePart = { readonly name: string; readonly size: number };

// value: what the disk of a place holds, in GB: its parts, everything else it holds when the source says it, what is
// value: free, and its whole.
// value: a folder its tool fills again, or `.cache`, which every program shares and which may hold more than a cache.
export type Rebuildable = StoragePart & { readonly shared?: true };

// value: an image fetched for a machine that no image uses any more, where it came from; `kept`, why a free
// value: leaves it and what takes it away, as the engine says it.
export type FetchedLeft = {
    readonly kept?: string;
    readonly name: string;
    readonly size?: number;
};

export type Unsized = { readonly name: string; readonly slow?: true };

export type Storage = {
    // value: what its tools can rebuild, each by what goes when it is freed, the largest first; and the folders with no
    // value: size, by their path from the home, and why.
    readonly rebuilt?: readonly Rebuildable[];
    readonly unsized?: readonly Unsized[];
    readonly fetched?: readonly FetchedLeft[];
    // value: what every image fetched for the machines takes, used or not, how many could not be sized, and what a free
    // value: of them gives back now.
    readonly fetches?: {
        readonly frees?: number;
        readonly size: number;
        readonly unsized?: number;
    };
    readonly free: number;
    readonly parts: readonly StoragePart[];
    readonly rest?: StoragePart;
    readonly total: number;
    // value: the volume it is, by the name its source gives it.
    readonly volume?: string;
};

// value: one port that listens on a place: its number, the program that holds it, who can reach it, and what it is.
export type Port = {
    readonly port: number;
    readonly program: Served<string>;
    readonly reach: string;
    readonly what: Served<string>;
};

// value: how a place is reached: the ports that listen on it, and how one signs in to it.
// value: a job that runs with no window, with the app it belongs to when it is known, or `many` of them the source only
// value: counted; `broken` when its last run failed or its program is gone.
export type BackgroundJob = {
    readonly app?: string;
    readonly broken?: true;
    readonly many?: number;
    readonly name: string;
    // value: one of Spwn's own jobs, which the engine never removes.
    readonly own?: true;
    readonly running?: true;
    readonly state: string;
};
// value: a port shared beyond its machine: its link, who can use it, and the machine that serves it when it is another.
export type Shared = {
    readonly link: string;
    readonly port: number;
    readonly reach: string;
    readonly through?: string;
};
// value: a port the owner said something outside Spwn opened: by what, its address when it was given, and whether
// value: that is known to be the internet. Whether anything listens on it is said by nobody.
export type Opened = {
    readonly by: string;
    readonly port: number;
    readonly url?: string;
    readonly wide: boolean;
};
// value: a port Spwn stopped sharing that its network still serves, until Spwn's next try takes it back.
export type Owed = Omit<Shared, 'link'>;
export type Network = {
    readonly open?: readonly Opened[];
    readonly owed?: readonly Owed[];
    readonly ports: readonly Port[];
    readonly shares?: readonly Shared[];
    readonly signIn: Served<string>;
};

// value: a folder a tool left behind on a machine: which, where it goes and its size, or why it cannot be moved.
export type Left = {
    readonly plugin: string;
    readonly from?: string;
    readonly size?: string;
    readonly to?: string;
    readonly why?: string;
};

// value: how an extension stands on one machine: on, off, not for this kind of machine, or unread with why; what
// value: decided it, the choices beneath, and the file when the file decides. `moved` names the shared source whose
// value: clone moved since it was read, which is then why.
export type Standing = {
    readonly all?: string;
    readonly default?: string;
    readonly file?: string;
    readonly from?: 'all' | 'default' | 'file' | 'switch';
    readonly moved?: string;
    readonly own?: string;
    readonly says?: string;
    readonly state: 'absent' | 'off' | 'on' | 'unread';
};

// value: one service a place is offered a sign-in to: its id, its name, whether it is signed in, and the sentence
// value: that says so; whether its sign-in is opened in Terminal, whether nobody could read it, and
// value: whether that is only because its program is not there.
export type Account = {
    readonly absent?: true;
    readonly id: string;
    readonly name: string;
    readonly said: string;
    readonly signedIn: boolean;
    readonly terminal?: true;
    readonly unknown?: true;
};

// value: whether a place is a server, what its check answered in a sentence and its tone, `off` with no check, when
// value: it was asked, how it is kept running, in a sentence, and whether that waits for its owner's yes; whether the
// value: place ran when all of it was read.
export type Serving = {
    readonly checked: number;
    readonly health: string;
    readonly keeps: Served<{
        // value: true whether the place runs or not.
        readonly either?: true;
        // value: its owner said yes to it, and may take that back.
        readonly given?: true;
        readonly says: string;
        readonly tone: 'off' | 'ok' | 'warn';
        readonly waits?: true;
    }>;
    readonly runs?: boolean;
    readonly server: boolean;
    readonly tone: 'off' | 'ok' | 'warn';
};

// value: whether a device is kept from sleeping: until an hour of its day, not at all, or awake as far as its source
// value: says, with no term.
export type Kept =
    | { readonly at: string; readonly kind: 'until' }
    | { readonly kind: 'awake' }
    | { readonly kind: 'may-sleep' };

// value: a device's keep-awake as it was read, and how the device is powered, in a sentence.
export type Awake = { readonly kept: Kept; readonly power: Served<string> };

// invariant: a secret of the vault is its name, its kind, what it is for, and what the engine read of its copy in the
// invariant: machines it is granted to, in the engine's words, and what ends its removal when one was cut short, which
// invariant: may be all that is left of it, with no kind. Its value is no field of the window's
// invariant: model: no read answers one, and nothing the window holds could carry one.
export type Secret = {
    readonly held?: string;
    readonly kind?: string;
    readonly name: string;
    readonly purpose: Served<string>;
    readonly unfinished?: string;
};

// value: the measured capacity and creation of a stopped temporary guest's disk, when its origin is known.
export type Disk = { readonly origin: string; readonly creation: string; readonly disk: number };
export type Leftover = {
    readonly review?: Disk;
    readonly device: string;
    readonly machine: string;
    readonly size: Served<number>;
};

// value: an image of this Mac: `unproved` when the engine cannot tell whether Spwn made the guest under its name, with
// value: `doubt`, the mark a name typed for that very guest is sent with; and `way`, the act that ends what was left.
export type ImageWay = { readonly act: 'again' | 'delete' | 'finish'; readonly image: string };
export type ImageState = 'absent' | 'fetching' | 'here' | 'interrupted' | 'older';

export type Image = {
    readonly doubt?: string;
    // value: the copy downloaded for it, with the GB it takes when they were read: its delete frees it too, unless
    // value: `stays` says why it does not.
    readonly download?: { readonly size?: number; readonly stays?: string };
    readonly name: string;
    readonly repair?: string;
    // value: the GB it takes on the disk, never 0 for one that was not measured.
    readonly size: Served<number>;
    // value: what it was made from, as its source names it.
    readonly source?: string;
    readonly state: ImageState;
    readonly unproved?: true;
    readonly system: string;
    readonly usedBy: Served<readonly string[]>;
    // value: the volume it is on, by the name its source gives it.
    readonly volume?: string;
    readonly way?: ImageWay;
};
