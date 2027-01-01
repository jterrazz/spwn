import { Mode, program, refused, wire } from '@spwn/core/extension';

// value: one machine as the extension sees it: whether it is a server, the check Spwn asks of it, whether it answers,
// and what its check answered, one of `answers`, `silent`, `no-curl`, `no-nc`, `unset`, `unreached`,
// or `unread`. A check that is a URL is said by its
// scheme, its host, its port and its path, never its query nor its fragment. Then whether it runs, how it is kept
// running, and while it is down, when it is tried next, in ISO 8601, UTC, and why it is not up, each empty when none.
const server = wire.document('', {
    machine: wire.text(),
    server: wire.bool(),
    check: wire.text(),
    up: wire.bool(),
    health: wire.text(),
    runs: wire.bool(),
    kept: wire.text(),
    next: wire.text(),
    why: wire.text(),
});

// value: the check answered healthy.
export const answers = 'answers';
// value: the check was asked and did not answer healthy within its five seconds.
export const silent = 'silent';
// value: the machine lacks the program that asks its check, `curl` of a URL and `nc` of a host and a port, so it was not
// asked.
export const noCurl = 'no-curl';
export const noNc = 'no-nc';
// value: no check is set, so the health of the server stops at whether it answers.
export const unset = 'unset';
// value: the machine does not answer, so its check was not asked.
export const unreached = 'unreached';
// value: the machine could not be read at all, among the others: whether it is a server is not known, and why says so.
export const unread = 'unread';

// value: how a server is kept running: it is started again whenever it stops by itself; it is not, since its owner
// stopped it; since its owner did not ask it to run yet; since nobody said yes to it for that machine, which only
// `servers.enable` asks, whatever marks it: its switch, its file or a choice for every machine; since it is this Mac; or
// since it is a server no longer.
export const keptUp = 'kept';
export const stopped = 'stopped';
export const unasked = 'unasked';
export const unapproved = 'unapproved';
export const never = 'never';
export const off = 'off';

// value: the servers among the machines a call answers for: the one it is asked of, or every machine of this Mac when it
// names none, the ones that could not be read said among them.
export const servers = wire.document('', { servers: wire.list(server) });

// invariant: a check refused is said by the machine it was given for, never by its own words, which may hold a secret.
export const badCheck = new Mode({
    code: 'servers.bad-check',
    repair: 'give `--check` a URL such as `https://web.example/health`, or a host and a port such as `web:5432`',
    type: refused,
    when: 'the check is neither an http or https URL with a host, nor a host and a port from 1 to 65535, so nothing changed',
});

export const declared = new Mode({
    code: 'servers.declared',
    repair: 'set `servers` to `on` under `extensions` in the followed file, then check `spwn servers list --on <machine>`',
    type: refused,
    when: 'the Machinefile the machine follows says under `extensions:` that it is no server, and the file wins, which Spwn never rewrites, so nothing changed',
});

export const notAServer = new Mode({
    code: 'servers.not-a-server',
    repair: 'nothing to do: `spwn servers list` names the servers',
    type: refused,
    when: 'the machine is no server, so there is nothing to disable',
});

export const unmarked = new Mode({
    code: 'servers.not-by-file',
    repair: 'see what it is now with `spwn servers list --on <machine>`, then decide again',
    type: refused,
    when: 'no Machinefile makes this machine a server any more, so nothing changed',
});

export const list = {
    answers: servers,
    errors: [],
    example: 'servers list --on mini-web',
    far: true,
    // value: a server stops or falls silent with no act, and Spwn asks its check once a minute.
    fresh: {
        after: [
            'extensions.*',
            'machinefile.*',
            'machines.*',
            'memory.reset',
            'plugins.*',
            'servers.*',
        ],
        most: 30,
    },
    inputs: {},
    mark: 'reads',
    name: 'servers.list',
    scope: 'never',
    summary:
        'List the machines marked as servers: whether each answers, whether its health check does, and whether it is kept running.',
} as const;

export const enable = {
    answers: server,
    confirm: () => ({
        consequence: `the machine is marked as a server: while Spwn is open, it asks its check every minute, and starts the machine again when it stops by itself and when Spwn opens, until you stop it from Spwn. A shutdown from inside the machine counts as stopping by itself. The mark does not keep its disk: a cleanup, or the rule \`old-benches\` when it is on, can still delete a stopped throwaway, until \`${program} machines keep\` keeps it`,
    }),
    errors: [badCheck, declared],
    example: 'servers enable --on mini-web --check https://web.example/health --confirm mini-web',
    far: true,
    inputs: {
        check: {
            help: 'what Spwn asks to know the server is healthy: an http or https URL, or host:port; given again, it replaces the check',
            how: 'flag',
        },
    },
    mark: 'plans',
    name: 'servers.enable',
    scope: 'never',
    summary:
        'Mark a machine as a server: Spwn starts it when Spwn opens and when it stops by itself, until you stop it, and asks its check every minute.',
} as const;

export const disable = {
    answers: server,
    confirm: () => ({
        consequence:
            'nothing starts the machine again when it stops, whatever its Machinefile says, until a person enables it again; it is no longer marked as a server, unless its Machinefile marks it; it keeps running, and its check and its data are kept',
    }),
    errors: [notAServer, unmarked],
    example: 'servers disable --on mini-web --yes',
    far: true,
    inputs: {
        'by-file': {
            help: 'only take back the yes to keep running a machine its Machinefile makes a server; refused when none does any more',
            how: 'switch',
        },
    },
    mark: 'confirm',
    name: 'servers.disable',
    scope: 'never',
    summary: 'Make a server an ordinary machine again: it keeps running, and nothing is deleted.',
} as const;
