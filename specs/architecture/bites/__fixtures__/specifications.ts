import type { Fixture } from '../../__setup__/bites.ts';

const builder = "import { specification } from '@spwn/test/specification';\n";
const machine = "import { ubuntu } from '@spwn/test/systems';\n";
const declared = 'packages/test/specs/integration/held.specification.ts';
const spec = 'packages/test/specs/integration/held/held.spec.ts';
const declaring = `${builder}${machine}export const { cleanup, integration } = specification.integration({ services: { machine: ubuntu.compose() } });\n`;

export const fixturesI37: readonly Fixture[] = [
    {
        breaks: 'a spec that imports the builder and a service itself, with no specification',
        patch: { [spec]: `${builder}${machine}` },
        rule: 'I-37',
        says: [
            `${spec}: line 1 imports @spwn/test/specification: only a *.specification.ts declares a specification and its services`,
            `${spec}: line 2 imports @spwn/test/systems: only a *.specification.ts declares a specification and its services`,
        ],
    },
    {
        breaks: 'a specification that composes a machine outside its services record',
        patch: {
            [declared]: `${builder}${machine}const made = ubuntu.compose();\nexport const { cleanup, integration } = specification.integration({ services: { machine: made } });\n`,
        },
        rule: 'I-37',
        says: [
            `${declared}: line 3 uses the service ubuntu outside the services record: each service is a value of the record the specification declares`,
        ],
    },
    {
        breaks: 'a spec that imports two specifications and a part of the package beside them',
        patch: {
            [declared]: declaring,
            'packages/test/specs/integration/other.specification.ts': declaring,
            [spec]: "import { integration } from '../held.specification.ts';\nimport { cleanup } from '../other.specification.ts';\nimport { defineDouble } from '@spwn/test/double';\n",
        },
        rule: 'I-37',
        says: [
            `${spec}: imports 2 specifications: a test file imports one`,
            `${spec}: line 3 imports @spwn/test/double beside its specification: a test file takes all it uses of the package through its one specification`,
        ],
    },
    {
        breaks: 'a specification that imports the cell under another name, which hides its tier from its text',
        patch: {
            [declared]: `${builder}import { cell as box } from '@spwn/test/cell';\nexport const { cleanup, integration } = specification.integration({ services: { cell: box() } });\n`,
        },
        rule: 'I-37',
        says: [
            `${declared}: line 2 imports cell as box: a face is imported under its own names, so a suite's tier reads from its text`,
        ],
    },
    {
        breaks: 'a specification that imports the cell as a namespace, which hides its tier from its text',
        patch: {
            [declared]: `${builder}import * as faces from '@spwn/test/cell';\nexport const { cleanup, integration } = specification.integration({ services: { cell: faces.cell() } });\n`,
        },
        rule: 'I-37',
        says: [
            `${declared}: line 2 imports * as faces from @spwn/test/cell: a face is imported under its own names, so a suite's tier reads from its text`,
        ],
    },
    {
        breaks: 'a specification that declares a cell beside a contract',
        patch: {
            [declared]: `${builder}import { cell, contract } from '@spwn/test/cell';\nexport const { cleanup, integration } = specification.integration({ services: { box: cell(), vm: contract() } });\n`,
        },
        rule: 'I-37',
        says: [
            `${declared}: declares a cell() and a contract(): no host holds both, so each is declared in a specification of its own`,
        ],
    },
];
