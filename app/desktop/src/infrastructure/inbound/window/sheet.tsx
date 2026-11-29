import { useState } from 'react';
import type { ReactElement } from 'react';

import { Button, Field, Sheet } from '../../../../../../ui/components/package/src/index.ts';
import type { Confirmed } from '../../../application/gateway/engine.ts';
import type { Calling } from './desk.ts';

// invariant: the sheet collects what the call asks and nothing else: a yes, or the name typed. It does not judge
// invariant: the name: the engine holds it against the one it knows, and refuses in its own sentence. Leaving the
// invariant: sheet answers nothing, and the call is not made.
/** The sheet of a call that asks to be confirmed: what is asked, what it costs, and the two answers. */
export function Confirming({
    action,
    answer,
}: {
    readonly action: Calling;
    readonly answer: (confirmed: Confirmed | undefined) => void;
}): ReactElement | undefined {
    const [typed, type] = useState('');
    if (action.asks.kind === 'none') {
        return undefined;
    }
    const named = action.asks.kind === 'name';
    const leave = (): void => {
        answer(undefined);
    };
    return (
        <Sheet
            actions={
                <>
                    <Button label="Cancel" press={leave} small={false} weight="plain" />
                    <Button
                        filled={action.weight === 'danger'}
                        label={action.asks.label}
                        off={named && typed === ''}
                        press={() => {
                            answer(named ? { kind: 'name', name: typed } : { kind: 'yes' });
                        }}
                        small={false}
                        weight={action.weight === 'danger' ? 'danger' : 'primary'}
                    />
                </>
            }
            detail={action.asks.detail}
            leave={leave}
            title={action.asks.title}
            {...(named
                ? {
                      field: (
                          <Field
                              hint={action.target ?? ''}
                              label="The name, typed to confirm"
                              text={typed}
                              type={type}
                          />
                      ),
                  }
                : {})}
        />
    );
}
