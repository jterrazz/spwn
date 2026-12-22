import { keys } from '../kernel/call/json.ts';
import { shownAddress, userPart } from '../kernel/secret/address.ts';
import type { Mcp, Secret, Server } from './contents.ts';
import { quoted } from './quote.ts';

type Keyed = Readonly<Record<string, unknown>>;

function isKeyed(value: unknown): value is Keyed {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTexts(value: unknown): value is readonly string[] {
    return Array.isArray(value) && value.every((one) => typeof one === 'string');
}

const named = /^[a-z][a-z0-9-]*$/u;
const npmPackage = /^(?:@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*@\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/u;
const uvxPackage = /^[A-Za-z0-9][\w.-]*@\d+(?:\.\d+)*[a-z0-9.+-]*$/u;
const address = /^https:\/\/[^\s/@?#]+(?:\/\S*)?$/u;
const reference = /^\$\{(?<name>[A-Z][A-Z0-9_]*)\}$/u;
const bearer = /^Bearer \$\{(?<name>[A-Z][A-Z0-9_]*)\}$/u;

const stdioKeys = new Set(['args', 'command', 'env', 'type']);
const remoteKeys = new Set(['headers', 'type', 'url']);

// value: what one server of the file reads as, or the sentences that refuse it; and the variables it names.
type Read = {
    readonly server?: Server;
    readonly said: readonly string[];
    readonly variables: readonly string[];
};

function others(entry: Keyed, allowed: ReadonlySet<string>): readonly string[] {
    return Object.keys(entry).filter((key) => !allowed.has(key));
}

function unknown(
    name: string,
    entry: Keyed,
    allowed: ReadonlySet<string>,
    what: string,
): readonly string[] {
    const extra = others(entry, allowed);
    return extra.length === 0
        ? []
        : [
              `its server ${name} holds ${extra.map((one) => `\`${one}\``).join(', ')}, which ${what} does not`,
          ];
}

function textOf(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

// value: the package a server is started from and the words after it, or the sentence that refuses them.
function packageOf(
    name: string,
    command: unknown,
    args: readonly string[],
): readonly [server: Server | undefined, said: readonly string[]] {
    const words = command === 'npx' && args[0] === '-y' ? args.slice(1) : args;
    const [first = '', ...rest] = words;
    const after = rest.length > 0 ? { args: rest } : {};
    if (command === 'npx' && npmPackage.test(first)) {
        return [{ name, npm: first, ...after }, []];
    }
    if (command === 'uvx' && uvxPackage.test(first)) {
        return [{ name, uvx: first, ...after }, []];
    }
    return [
        undefined,
        [
            `its server ${name} is started by ${quoted(textOf(command))} with ${quoted(first)}: a server is started by \`npx\` or \`uvx\`, its package first at its exact version, as \`@scope/name@1.2.3\``,
        ],
    ];
}

// value: the secrets of a server's `env`, each a variable handed under its own name, or the sentences that refuse
// one written otherwise.
function secretsOf(
    name: string,
    env: unknown,
): readonly [secrets: readonly Secret[], said: readonly string[]] {
    if (!isKeyed(env)) {
        return [[], [`the \`env\` of its server ${name} is no map of variables`]];
    }
    const secrets: Secret[] = [];
    const said: string[] = [];
    for (const [key, value] of Object.entries(env)) {
        if (reference.exec(textOf(value))?.groups?.name === key) {
            secrets.push({ account: '', env: key });
        } else {
            said.push(
                `the variable ${key} of its server ${name} is given ${quoted(textOf(value))}: a variable is handed under its own name, \`${key}: \${${key}}\`, never as a value`,
            );
        }
    }
    return [secrets, said];
}

// invariant: a server started here is `npx` or `uvx` with its package first, at its exact version (`npx -y` allowed
// before it), and each variable of its `env` is handed under its own name, `GITHUB_TOKEN: ${GITHUB_TOKEN}`, never a
// value written in the file.
function started(name: string, entry: Keyed): Read {
    const { args = [], command, env = {}, type = 'stdio' } = entry;
    if (!isTexts(args)) {
        return { said: [`the \`args\` of its server ${name} are no list of texts`], variables: [] };
    }
    const [server, unstarted] = packageOf(name, command, args);
    const [secrets, unsecret] = secretsOf(name, env);
    const said = [
        ...unknown(name, entry, stdioKeys, 'a server started here'),
        ...(type === 'stdio'
            ? []
            : [
                  `its server ${name} is of the type ${quoted(textOf(type))}, which Spwn does not start`,
              ]),
        ...unstarted,
        ...unsecret,
    ];
    const variables = secrets.map((one) => one.env);
    return server === undefined || said.length > 0
        ? { said, variables }
        : { said, server: secrets.length > 0 ? { ...server, secrets } : server, variables };
}

// value: the variable a remote server's `Authorization` header hands as its bearer token, or the sentences that
// refuse any other header.
function bearerOf(
    name: string,
    headers: unknown,
): readonly [variables: readonly string[], said: readonly string[]] {
    if (!isKeyed(headers)) {
        return [[], [`the \`headers\` of its server ${name} are no map`]];
    }
    const variables: string[] = [];
    const said: string[] = [];
    for (const [key, value] of Object.entries(headers)) {
        const held = key === 'Authorization' ? bearer.exec(textOf(value))?.groups?.name : undefined;
        if (held === undefined) {
            said.push(
                `its server ${name} is sent the header ${key}: a remote server is sent \`Authorization: Bearer \${VAR}\` alone`,
            );
        } else {
            variables.push(held);
        }
    }
    return [variables, said];
}

// invariant: a remote server is reached over https, `type: http`, and handed at most one secret, as the bearer token
// of its `Authorization` header.
function reached(name: string, entry: Keyed): Read {
    const { headers = {}, type, url } = entry;
    const [variables, unsent] = bearerOf(name, headers);
    const at = textOf(url);
    const said = [
        ...unknown(name, entry, remoteKeys, 'a remote server'),
        ...(type === 'http'
            ? []
            : [`its server ${name} is reached at an address with no \`type: http\``]),
        ...(address.test(at)
            ? []
            : [
                  `its server ${name} is reached at ${quoted(shownAddress(at))}${userPart(at)}, which is no address of https`,
              ]),
        ...unsent,
    ];
    const [token] = variables;
    return said.length > 0
        ? { said, variables }
        : {
              said,
              server: {
                  name,
                  url: at,
                  ...(token === undefined ? {} : { secrets: [{ account: '', env: token }] }),
              },
              variables,
          };
}

function serverOf(name: string, entry: unknown): Read {
    if (!named.test(name)) {
        return {
            said: [
                `its server ${quoted(name)} is not named in lowercase letters, digits and dashes`,
            ],
            variables: [],
        };
    }
    if (!isKeyed(entry)) {
        return { said: [`its server ${name} is no map of keys`], variables: [] };
    }
    return 'url' in entry || entry.type === 'http' ? reached(name, entry) : started(name, entry);
}

// value: the first key some map of a JSON text writes a second time, at any depth; none when each is written once.
function repeated(raw: string): string | undefined {
    const written = keys(raw);
    if (written === undefined) {
        return undefined;
    }
    const names = written.map((one) => one.key);
    const twice = names.find((one, at) => names.indexOf(one) !== at);
    return twice ?? written.map((one) => repeated(one.raw)).find((one) => one !== undefined);
}

function serversIn(text: string): readonly [Keyed | undefined, readonly string[], string] {
    const top = keys(text);
    if (top === undefined) {
        return [undefined, [], 'it is no JSON object'];
    }
    const extra = top.filter((one) => one.key !== 'mcpServers').map((one) => one.key);
    if (extra.length > 0) {
        return [
            undefined,
            [],
            `it holds ${extra.map((one) => `\`${one}\``).join(', ')} beside \`mcpServers\``,
        ];
    }
    const held = top.find((one) => one.key === 'mcpServers');
    const listed = held === undefined ? undefined : keys(held.raw);
    if (held === undefined || listed === undefined) {
        return [undefined, [], 'it holds no `mcpServers` map'];
    }
    const names = listed.map((one) => one.key);
    const twice = names.find((one, at) => names.indexOf(one) !== at);
    if (twice !== undefined) {
        return [undefined, [], `it names the server ${twice} twice: a plugin gives a server once`];
    }
    const again = repeated(held.raw);
    if (again !== undefined) {
        return [undefined, [], `it writes the key ${again} twice in one map`];
    }
    const parsed: unknown = JSON.parse(held.raw);
    return isKeyed(parsed) ? [parsed, names, ''] : [undefined, [], 'it holds no `mcpServers` map'];
}

// invariant: the servers of a plugin are read from its `mcpServers` file, whole or not at all: a file that is no JSON
// object holding `mcpServers` alone, a server named twice, a server not pinned to one version or not reached over
// https, a value written where a `${VAR}` is, a `${VAR}` no account of `accounts:` gives, or an account no `${VAR}`
// asks, refuses the plugin, every sentence said. Each secret is handed the account `accounts:` names for its variable.
export function serversOf(
    raw: Uint8Array,
    given: Mcp,
): readonly [servers: readonly Server[], said: readonly string[]] {
    const file = quoted(given.from);
    const [held, names, broken] = serversIn(new TextDecoder().decode(raw));
    if (held === undefined) {
        return [[], [`its MCP servers' file ${file} is refused: ${broken}`]];
    }
    const accounts = given.accounts ?? {};
    const servers: Server[] = [];
    const said: string[] = [];
    const asked = new Set<string>();
    for (const name of names) {
        const read = serverOf(name, held[name]);
        said.push(...read.said);
        for (const variable of read.variables) {
            asked.add(variable);
            if (accounts[variable] === undefined) {
                said.push(
                    `its server ${name} names \${${variable}}, which no account of \`accounts:\` gives`,
                );
            }
        }
        if (read.server !== undefined) {
            servers.push({
                ...read.server,
                ...(read.server.secrets === undefined
                    ? {}
                    : {
                          secrets: read.server.secrets.map((one) => ({
                              account: accounts[one.env] ?? '',
                              env: one.env,
                          })),
                      }),
            });
        }
    }
    for (const variable of Object.keys(accounts)) {
        if (!asked.has(variable)) {
            said.push(`its account for ${variable} is given to no \${${variable}} of ${file}`);
        }
    }
    return said.length > 0 ? [[], said] : [servers, []];
}
