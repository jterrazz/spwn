import type { Fixture } from '../../__setup__/bites.ts';

const alone = 'says wire.vocabulary: a document of the kernel is declared in core/kernel alone';
const whole =
    'says wire, held as a value: a document of the kernel is declared in core/kernel alone, and a member is read from `wire` by its name';

export const fixturesI22: readonly Fixture[] = [
    {
        rule: 'I-22',
        breaks: 'an extension that declares a document of the kernel',
        patch: {
            'extensions/accounts/contract/list.ts':
                "import { wire } from '@spwn/core/kernel/schema';\nexport const list = wire.vocabulary('List', { name: wire.text() });\n",
        },
        says: [`extensions/accounts/contract/list.ts: ${alone}`],
    },
    {
        rule: 'I-22',
        breaks: 'an extension that reaches it through the namespace of its module',
        patch: {
            'extensions/accounts/contract/list.ts':
                "import * as schema from '@spwn/core/kernel/schema';\nexport const list = schema.wire['vocabulary']('List', {});\n",
        },
        says: [`extensions/accounts/contract/list.ts: ${alone}`],
    },
    {
        rule: 'I-22',
        breaks: 'an extension that takes it out of the value under another name',
        patch: {
            'extensions/accounts/contract/list.ts':
                "import { wire as w } from '@spwn/core/kernel/schema';\nconst { vocabulary: named } = w;\nexport const list = named('List', {});\n",
        },
        says: [`extensions/accounts/contract/list.ts: ${alone}`],
    },
    {
        rule: 'I-22',
        breaks: 'an extension that holds the value whole, where a member is not read from it by name',
        patch: {
            'extensions/accounts/contract/list.ts':
                "import { wire } from '@spwn/core/kernel/schema';\nconst w = wire;\nexport const list = w.vocabulary('List', {});\n",
        },
        says: [`extensions/accounts/contract/list.ts: ${whole}`],
    },
    {
        rule: 'I-22',
        breaks: 'a brick of the engine that declares a document of the kernel',
        patch: {
            'core/engine/host/host.ts':
                "import { wire } from '../../kernel/schema/schema.ts';\nexport const hosted = wire.vocabulary('Hosted', {});\n",
        },
        says: [`core/engine/host/host.ts: ${alone}`],
    },
];
