import { Mode, refused, wire } from '@spwn/core/extension';

// value: one machine as the extension sees it: whether it is a server, the check Spwn asks of it, whether it answers,
// and what its check answered, one of `answers`, `silent`, `unset`, `unreached`. A check that is a URL is said by its
// scheme, its host, its port and its path, never its query nor its fragment.
export const server = wire.document('', {
    machine: wire.text(),
    server: wire.bool(),
    check: wire.text(),
    up: wire.bool(),
    health: wire.text(),
});

// value: the check answered healthy.
export const answers = 'answers';
// value: the check was asked and did not answer healthy within its five seconds.
export const silent = 'silent';
// value: no check is set, so the health of the server stops at whether it answers.
export const unset = 'unset';
// value: the machine does not answer, so its check was not asked.
export const unreached = 'unreached';

// value: the servers among the machines a call answers for: the machine it is asked of when it is one, none else.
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
    repair: 'set `servers` to `on` or `off` under `extensions` in the followed file, then check `spwn servers list --on <machine>`',
    type: refused,
    when: 'the Machinefile the machine follows says under `extensions:` whether it is a server, and the file wins, which Spwn never rewrites, so nothing changed',
});

export const notAServer = new Mode({
    code: 'servers.not-a-server',
    repair: 'nothing to do: `spwn servers list` names the servers',
    type: refused,
    when: 'the machine is no server, so there is nothing to disable',
});

export const list = {
    answers: servers,
    errors: [],
    example: 'servers list --on mini-web',
    far: true,
    inputs: {},
    mark: 'reads',
    name: 'servers.list',
    summary:
        'List the machines marked as servers: whether each answers, and whether its health check does.',
} as const;

export const enable = {
    answers: server,
    confirm: () => ({
        consequence:
            'the machine is marked as a server, and its check is asked from it each time it is read. Spwn does not start it, bring it back when it stops, open it to the network or keep its disk: a throwaway stays one, which an upkeep rule can delete once stopped, until `machines keep` keeps it',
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
    mark: 'confirm',
    name: 'servers.enable',
    summary:
        'Mark a machine as a server and keep the check asked when it is read. It is not started, restarted or kept from deletion.',
} as const;

export const disable = {
    answers: server,
    confirm: () => ({
        consequence:
            'the machine is no longer marked as a server, so its check is no longer asked; it keeps running, nothing is deleted, and its check is kept for the next enable',
    }),
    errors: [notAServer, declared],
    example: 'servers disable --on mini-web --yes',
    far: true,
    inputs: {},
    mark: 'confirm',
    name: 'servers.disable',
    summary: 'Make a server an ordinary machine again: it keeps running, and nothing is deleted.',
} as const;
