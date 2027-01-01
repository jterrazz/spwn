// value: a machine of this Mac as the owner's ssh reaches it: its name, the host it is written as, and its host key
// as its record pins it, `ssh-ed25519` then its key.
export type Reachable = { readonly hostKey: string; readonly name: string };

// value: where the files the owner's ssh reads lie, by their whole paths: the program that carries a session, the
// agent's socket, the device key's public file, and Spwn's own known hosts; and what the names of the program's
// machines end with in the file his `Include` reads, its channel's hosts.
export type Places = {
    readonly agent: string;
    readonly device: string;
    readonly hosts: string;
    readonly known: string;
    readonly program: string;
};

const plainName = /^[a-z0-9][a-z0-9-]{0,62}$/u;
const plainKey = /^ssh-ed25519 [A-Za-z0-9+/]+={0,2}$/u;

// invariant: a path is one word of ssh only in double quotes, its quote, backslash, dollar and backtick escaped for the
// shell a ProxyCommand runs in, and its `%` doubled, so ssh reads no token in it; a path that holds a control character
// is refused, since no quote keeps a line's end inside one line of ssh.
function quoted(text: string): string {
    if (/\p{Cc}/u.test(text)) {
        throw new Error(
            `a place of Spwn's own ssh holds a control character: ${JSON.stringify(text)}`,
        );
    }
    return `"${text.replaceAll(/[\\"$`]/gu, (one) => `\\${one}`).replaceAll('%', '%%')}"`;
}

// invariant: a place of the program's state is read by ssh with no shell, where a backslash escapes nothing and `${`
// names a variable, so a state path that holds a dollar or a backtick is refused rather than escaped.
function stated(text: string): string {
    if (/[$`]/u.test(text)) {
        throw new Error(
            `a place of Spwn's own ssh holds a dollar or a backtick: ${JSON.stringify(text)}`,
        );
    }
    return quoted(text);
}

// value: the tail of Spwn's own configuration, which a name with no block of its own reads: no way to it, so nothing
// of the owner's is offered; no agent, no password, and no host key trusted.
const closed = [
    'Host *',
    '  ProxyCommand /usr/bin/false',
    '  StrictHostKeyChecking yes',
    '  UserKnownHostsFile /dev/null',
    '  GlobalKnownHostsFile none',
    '  IdentityAgent none',
    '  IdentitiesOnly yes',
    '  PasswordAuthentication no',
    '  KbdInteractiveAuthentication no',
    '',
].join('\n');

// invariant: a machine is pinned when its record holds a host key; only a name of the machines' grammar and a key
// `ssh-ed25519` then its base64 alone are ever written, so a record cannot write a line of its own into the files ssh
// reads, nor a name ssh reads as an option. The machines come by their names.
function pinned(machines: readonly Reachable[]): readonly Reachable[] {
    return machines
        .filter((one) => plainName.test(one.name) && plainKey.test(one.hostKey))
        .toSorted((one, other) => (one.name < other.name ? -1 : one.name > other.name ? 1 : 0));
}

type Option = readonly [key: string, value: string];

// value: the options every session to a machine is held to, around how it is carried, the key it offers and where the
// pin of the machine is read.
function options(
    name: string,
    { carried, keys, pin }: Readonly<Record<'carried' | 'keys' | 'pin', readonly Option[]>>,
): readonly Option[] {
    return [
        ['HostName', name],
        ['HostKeyAlias', name],
        ['User', 'admin'],
        ...carried,
        ...keys,
        ['PasswordAuthentication', 'no'],
        ['KbdInteractiveAuthentication', 'no'],
        ['ForwardAgent', 'no'],
        ...pin,
        ['GlobalKnownHostsFile', 'none'],
        ['StrictHostKeyChecking', 'yes'],
        ['UpdateHostKeys', 'no'],
        ['CheckHostIP', 'no'],
        ['ServerAliveInterval', '10'],
        ['ServerAliveCountMax', '3'],
        ['HostKeyAlgorithms', 'ssh-ed25519'],
    ];
}

// value: where a machine that reaches another finds its own program and the agent's socket of its door, and the call
// its session is asked by.
export type Doorstep = { readonly agent: string; readonly call: string; readonly program: string };

// invariant: a machine reaches another with no file written: its ssh reads no configuration, is carried by its own
// program through its door, offers the key its door's agent holds alone, and holds the other to the pin the Mac told
// it, printed by `/bin/echo`. A pin that is no key of ssh is refused before any word is made.
export function throughDoor({ hostKey, name }: Reachable, at: Doorstep): readonly string[] {
    if (!plainName.test(name) || !plainKey.test(hostKey)) {
        throw new Error(`the host key of ${JSON.stringify(name)} is no key of ssh`);
    }
    const held = options(name, {
        carried: [['ProxyCommand', `${quoted(at.program)} internal pipe ${at.call} ${name}`]],
        keys: [
            ['IdentityAgent', stated(at.agent)],
            ['IdentityFile', 'none'],
        ],
        pin: [
            ['KnownHostsCommand', `/bin/echo ${name} ${hostKey}`],
            ['UserKnownHostsFile', 'none'],
        ],
    });
    return ['-F', 'none', ...held.flatMap(([key, value]) => ['-o', `${key}=${value}`])];
}

// invariant: each machine pinned of those handed gets one block, by its name then the hosts given, which ssh reaches
// by the machine's own name only through the program's `internal pipe`, offering the device key through Spwn's agent
// alone, no password and no forwarding, and holding the host key to the pin: Spwn's own known hosts and no other, the
// key checked strictly, never updated. A sign of life is asked of a silent machine each 10 s, and the third with no
// answer ends the session, so a terminal on a machine that is gone ends by itself within 40 s. The file his `Include` reads names each by its channel's hosts, so two
// channels' machines of one name are two hosts of his, and ends with a bare `Host *`, so the lines after the `Include`
// of the owner's file read as they did before it; Spwn's own configuration names each bare and ends closed (`own`), so
// a name with no block is dialed nowhere.
function blocks(machines: readonly Reachable[], at: Places, hosts: string): string {
    return pinned(machines)
        .map((one) =>
            [
                `Host ${one.name}${hosts}`,
                ...options(one.name, {
                    carried: [['ProxyCommand', `${quoted(at.program)} internal pipe %h`]],
                    keys: [
                        ['IdentityAgent', stated(at.agent)],
                        ['IdentityFile', stated(at.device)],
                        ['IdentitiesOnly', 'yes'],
                    ],
                    pin: [['UserKnownHostsFile', stated(at.known)]],
                }).map(([key, value]) => `  ${key} ${value}`),
                '',
            ].join('\n'),
        )
        .join('');
}

export function config(machines: readonly Reachable[], at: Places): string {
    return `${blocks(machines, at, at.hosts)}Host *\n`;
}

export function own(machines: readonly Reachable[], at: Places): string {
    return `${blocks(machines, at, '')}${closed}`;
}

// value: the line of Spwn's known hosts for each machine pinned.
export function knownHosts(machines: readonly Reachable[]): string {
    return pinned(machines)
        .map((one) => `${one.name} ${one.hostKey}\n`)
        .join('');
}

// value: the machines his file declares no `Host` of, as name then hosts: the only ones his `Include` gets a block for.
export function undeclared(
    machines: readonly Reachable[],
    his: readonly string[],
    hosts = '',
): readonly Reachable[] {
    return machines.filter((one) => !his.includes(`${one.name}${hosts}`));
}

// value: every name a `Host` line of the owner's file declares, a pattern included, whatever case its keyword is
// written in; Spwn's own block in it declares none, since it holds an `Include` alone.
export function declared(his: string): readonly string[] {
    return his.split('\n').flatMap((line) => {
        const fields = line.replaceAll('=', ' ').trim().split(/\s+/u);
        if (fields.length < 2 || fields[0]?.toLowerCase() !== 'host') {
            return [];
        }
        return fields.slice(1).map((name) => name.replaceAll(/^"+|"+$/gu, ''));
    });
}

// value: the one line of the block led in the owner's file: the `Include` of the file Spwn writes for it, whose path
// ssh reads with no token, so one holding a `%` is refused rather than doubled.
export function include(path: string): string {
    if (path.includes('%')) {
        throw new Error(`a place of Spwn's own ssh holds a %: ${JSON.stringify(path)}`);
    }
    return `Include ${stated(path)}`;
}
