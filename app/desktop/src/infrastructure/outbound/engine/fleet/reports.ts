import type { BackgroundJob } from '../../../../application/fleet/exposed.ts';
import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Link } from '../watched.ts';
import { askedOnce, everyOf, isObject, textOf } from './asked.ts';
import refusals from './refusals.generated.json' with { type: 'json' };

function details(item: Record<string, unknown>) {
    const reason =
        textOf(item, 'sentence') ??
        (item.failure === refusals.badMachinefile ? 'Its Machinefile is not valid.' : undefined);
    return {
        ...(typeof item.actor === 'string' ? { actor: item.actor } : {}),
        ...(typeof item.rule === 'string' ? { rule: item.rule } : {}),
        ...(typeof item.took === 'number' ? { took: item.took } : {}),
        ...(reason === undefined ? {} : { sentence: reason }),
    };
}

export function journalOf(link: Link): Fleet['journal'] {
    return askedOnce(link, {
        call: 'journal.show',
        what: 'the journal',
        read: (answer) =>
            isObject(answer)
                ? everyOf(answer.lines, (item) => {
                      const at = Date.parse(textOf(item, 'at') ?? '');
                      const who = textOf(item, 'call');
                      const result = textOf(item, 'outcome');
                      const output = textOf(item, 'output');
                      if (
                          !isObject(item) ||
                          !Number.isFinite(at) ||
                          who === undefined ||
                          result === undefined
                      ) {
                          return;
                      }
                      return {
                          at,
                          who,
                          what: textOf(item, 'failure') ?? result,
                          result,
                          ...details(item),
                          call: who,
                          where: textOf(item, 'target') ?? '',
                          duration: 0,
                          ...(output === undefined ? {} : { output }),
                      };
                  })
                : undefined,
    });
}

const names: Readonly<Record<string, string>> = {
    spwn: 'Spwn',
    known: 'Known apps',
    unknown: 'Other jobs',
};

export function jobsOf(answer: unknown): readonly BackgroundJob[] | undefined {
    const visible = everyOf(isObject(answer) ? answer.automations : undefined, (one) => {
        const name = textOf(one, 'label');
        const group = textOf(one, 'group');
        const run = textOf(one, 'run');
        if (name === undefined || group === undefined || run === undefined) {
            return;
        }
        return {
            ...(group === 'failing' || group === 'orphan' ? { broken: true as const } : {}),
            name,
            state:
                group === 'failing'
                    ? 'Last run failed'
                    : group === 'orphan'
                      ? 'Program missing'
                      : run,
        };
    });
    const folded = everyOf(isObject(answer) ? answer.folded : undefined, (one) => {
        const name = textOf(one, 'group');
        const count =
            isObject(one) &&
            typeof one.jobs === 'number' &&
            Number.isSafeInteger(one.jobs) &&
            one.jobs >= 0
                ? one.jobs
                : undefined;
        return name !== undefined && count !== undefined
            ? {
                  name: Object.hasOwn(names, name) ? (names[name] ?? name) : name,
                  state: String(count),
              }
            : undefined;
    });
    return visible && folded ? [...visible, ...folded] : undefined;
}
