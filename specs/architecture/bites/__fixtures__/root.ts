import type { Fixture } from '../../__setup__/bites.ts';

const files = 'packages/primitives/library/internal/infrastructure/files';

const spells = (file: string, line: number): string =>
    `${file}: line ${String(line)} spells a way to root outside the one port: a run as root goes through the root port of packages/core/engine/system, whose files alone spell it; the owner is told a line in a repair or a summary`;

const word = ['su', 'do'].join('');

export const fixturesW01: readonly Fixture[] = [
    {
        rule: 'W-01',
        breaks: 'a command that runs as root',
        patch: {
            [`${files}/root.ts`]: `import { spawn } from 'node:child_process';\nexport const root = spawn('${word}', ['reboot']);\n`,
        },
        says: [spells(`${files}/root.ts`, 2)],
    },
    {
        rule: 'W-01',
        breaks: 'a script line that asks for root',
        patch: { [`${files}/script.ts`]: `export const script = \`${word} apt-get install git\`;\n` },
        says: [spells(`${files}/script.ts`, 1)],
    },
    {
        rule: 'W-01',
        breaks: 'a run as root beside the port, in the door of this computer',
        patch: {
            'packages/core/engine/system/internal/infrastructure/local/root.ts': `export const asRoot = ['${word}', '-n'];\n`,
        },
        says: [spells('packages/core/engine/system/internal/infrastructure/local/root.ts', 1)],
    },
    {
        rule: 'W-01',
        breaks: "a folder below the port's, which is not the port",
        patch: {
            'packages/core/engine/system/internal/application/root/more/more.ts': `export const program = '/usr/bin/${word}';\n`,
        },
        says: [spells('packages/core/engine/system/internal/application/root/more/more.ts', 1)],
    },
    {
        rule: 'W-01',
        breaks: 'root asked of osascript',
        patch: {
            [`${files}/ask.ts`]: "export const ask = 'do shell script \"reboot\" with administrator privileges';\n",
        },
        says: [spells(`${files}/ask.ts`, 1)],
    },
    {
        rule: 'W-01',
        breaks: 'a word of root put together from two parts outside the port',
        patch: { [`${files}/joined.ts`]: "export const climb = 'do' + 'as reboot';\n" },
        says: [spells(`${files}/joined.ts`, 1)],
    },
    {
        rule: 'W-01',
        breaks: 'a word of root put together in a template outside the port',
        patch: { [`${files}/template.ts`]: "export const climb = `${'su'}do reboot`;\n" },
        says: [spells(`${files}/template.ts`, 1)],
    },
    {
        rule: 'W-01',
        breaks: 'a word of root put together by joining a list outside the port',
        patch: { [`${files}/list.ts`]: "export const climb = ['pk', 'exec'].join('');\n" },
        says: [spells(`${files}/list.ts`, 1)],
    },
];

const agentCode = (file: string, name: string): string =>
    `${file}: imports ${name} of ssh2, the code of an ssh agent: only packages/core/engine/link/ speaks to one, and holds the device key alone`;

const variable = ['SSH', 'AUTH', 'SOCK'].join('_');

const agentVariable = (file: string): string =>
    `${file}: names ${variable}: the program's own agent never reaches the owner's, and nothing hands his variable on`;

export const fixturesW04: readonly Fixture[] = [
    {
        rule: 'W-04',
        breaks: 'the engine face that imports the code of an ssh agent',
        patch: { 'apps/engine/relay.ts': "import { BaseAgent } from 'ssh2';\nexport const relay = BaseAgent;\n" },
        says: [agentCode('apps/engine/relay.ts', 'BaseAgent')],
    },
    {
        rule: 'W-04',
        breaks: "a brick that reads the owner's agent by its variable",
        patch: {
            'packages/core/machine/machine/internal/infrastructure/own/agent.ts': `export const owners = '${variable}';\n`,
        },
        says: [agentVariable('packages/core/machine/machine/internal/infrastructure/own/agent.ts')],
    },
    {
        rule: 'W-04',
        breaks: "the link's own agent that finds the owner's by its variable",
        patch: {
            'packages/core/engine/link/internal/infrastructure/door/relay.ts': `export const his = process.env.${variable};\n`,
        },
        says: [agentVariable('packages/core/engine/link/internal/infrastructure/door/relay.ts')],
    },
    {
        rule: 'W-04',
        breaks: "the released fleet's adapter that imports an agent",
        patch: {
            'packages/core/machine/machine/internal/infrastructure/replaced/agent.ts':
                "import { OpenSSHAgent } from 'ssh2';\nexport const agent = OpenSSHAgent;\n",
        },
        says: [agentCode('packages/core/machine/machine/internal/infrastructure/replaced/agent.ts', 'OpenSSHAgent')],
    },
    {
        rule: 'W-04',
        breaks: 'a brick that reaches an agent through the namespace of the library',
        patch: {
            'packages/core/machine/machine/internal/infrastructure/own/relay.ts':
                "import * as ssh from 'ssh2';\nexport const agent = ssh.createAgent;\n",
        },
        says: [agentCode('packages/core/machine/machine/internal/infrastructure/own/relay.ts', 'createAgent')],
    },
];

// value: what the two rules of root and of the agent leave alone: the engine's own files, a failure that tells the
// owner the line to type, the word of the plugin's manifest that names the need, a type of that word, the link's agent,
// and a proof that clears the variable for the program it runs.
export const rootKept: Readonly<Record<string, string>> = {
    'packages/core/engine/system/internal/application/root/steps.ts': `export const program = '/usr/bin/${word}';\n`,
    'packages/core/engine/system/contract/errors.ts': `export const given = { code: 'system.root-held', repair: 'give them back yourself with \`${word} -k\` in a terminal', when: 'a step ran as root' };\n`,
    'packages/core/plugin/words.ts': `export const need = { says: 'the rights of an administrator', value: '${word}' } as const;\nexport type Needs = readonly '${word}'[];\n`,
    'packages/core/engine/link/internal/infrastructure/door/key.ts':
        "import { BaseAgent } from 'ssh2';\nexport class Enclave extends BaseAgent {}\n",
    'packages/core/engine/link/internal/infrastructure/door/__tests__/dial.test.ts': `import { test } from 'bun:test';\nexport const env = { ${variable}: '/tmp/agent' };\n`,
};
