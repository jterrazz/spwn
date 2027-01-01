import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

type Decision = { title: string; detail: string; accept: () => void };
const Decisions = createContext<((request: Decision) => void) | undefined>(undefined);

export function useDecision() {
    const ask = useContext(Decisions);
    return (accept: () => void, name?: string) => {
        if (ask === undefined) {
            throw new Error('A draft change requires the window confirmation host.');
        }
        ask(
            name === undefined
                ? {
                      title: 'Replace the current draft?',
                      detail: 'Unsaved changes will be lost. Cancel to save the draft or copy its YAML first.',
                      accept,
                  }
                : {
                      title: `Replace ${name}?`,
                      detail: 'This will overwrite the draft kept under that name.',
                      accept,
                  },
        );
    };
}

function Question({ request, close }: { request: Decision; close: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const element = dialog.current;
        element?.showModal();
        return () => {
            element?.close();
        };
    }, []);
    return (
        <dialog
            aria-describedby="replace-detail"
            aria-labelledby="replace-title"
            className="st-review"
            onCancel={close}
            ref={dialog}
        >
            <h2 id="replace-title">{request.title}</h2>
            <p id="replace-detail">{request.detail}</p>
            <div className="st-row">
                <button className="btn" onClick={close} type="button">
                    Cancel
                </button>
                <button
                    className="btn pri"
                    onClick={() => {
                        close();
                        request.accept();
                    }}
                    type="button"
                >
                    Replace
                </button>
            </div>
        </dialog>
    );
}

export function DraftDecisions({ children }: { children: ReactNode }) {
    const [request, ask] = useState<Decision>();
    return (
        <Decisions.Provider value={ask}>
            {children}
            {request && (
                <Question
                    close={() => {
                        ask(undefined);
                    }}
                    request={request}
                />
            )}
        </Decisions.Provider>
    );
}
