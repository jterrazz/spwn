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
