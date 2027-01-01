import { AS_TYPED } from '../parts/typed.ts';
import { Btn, Title } from './controls.tsx';
import { DraftActions } from './draft-actions.tsx';
import { DraftReview } from './draft-review.tsx';
import { DraftSaving } from './draft-saving.tsx';
import type { ComposerState } from './draft-session.ts';
import { useComposer } from './draft-session.ts';
import { useTitles } from './draft-window.tsx';
import { sized } from './drafts.ts';
import { EditorFields } from './editor-fields.tsx';

type Props = { state: ComposerState };
function SourcePicker({
    state: {
        model: { name, key, fileName },
        saved,
        switchFile,
    },
}: Props) {
    const jobNames = useTitles();
    return (
        <Title small={name || 'Untitled'} title="Machinefile Editor">
            <select
                aria-label="Start from"
                onChange={(e) => {
                    switchFile(e.target.value);
                }}
                value={saved[name]?.origin === key ? name : key}
            >
                {Object.entries(jobNames).map(([k, t]) => (
                    <option key={k} value={k}>
                        {t}
                    </option>
                ))}
                <option value="blank">Blank Ubuntu</option>
                {key === 'import' && <option value="import">{fileName ?? 'Imported file'}</option>}
                {Object.keys(saved).map((k) => (
                    <option key={k} value={k}>
                        Draft · {k}
                    </option>
                ))}
            </select>
            <Btn
                i="refresh-cw"
                onClick={() => {
                    switchFile(key);
                }}
            >
                Reset
            </Btn>
        </Title>
    );
}
function Changes({
    state: {
        model: { key, doc, changed, annotated },
        sourceFile,
    },
}: Props) {
    const jobNames = useTitles();
    return (
        <div className="st-card">
            <h3>
                Compared with{' '}
                {key === 'import' ? 'imported file' : (jobNames[key] ?? 'Blank Ubuntu')}
            </h3>
            <p>File changes only. The target machine determines the execution plan.</p>
            {!changed && (
                <p>{annotated ? 'Only YAML formatting or comments changed.' : 'No changes yet.'}</p>
            )}
            {[...new Set([...Object.keys(sourceFile), ...Object.keys(doc)])]
                .filter(
                    (k) =>
                        JSON.stringify(sourceFile[k], null, 2) !== JSON.stringify(doc[k], null, 2),
                )
                .map((k) => (
                    <div key={k}>
                        <h4>{k}</h4>
                        {sourceFile[k] !== undefined && (
                            <pre className="st-old">{JSON.stringify(sourceFile[k], null, 2)}</pre>
                        )}
                        {doc[k] !== undefined && (
                            <pre className="st-added">{JSON.stringify(doc[k], null, 2)}</pre>
                        )}
                    </div>
                ))}
        </div>
    );
}
function Design({ state }: Props) {
    const {
        model: { doc },
        editor: { tab, source, choose, write },
        editing,
        update,
    } = state;
    return (
        <section>
            <div className="st-row st-switch">
                {['Design', 'YAML', 'Changes'].map((t) => (
                    <Btn
                        aria-pressed={t === tab}
                        key={t}
                        onClick={() => {
                            choose(t);
                        }}
                    >
                        {t}
                    </Btn>
                ))}
            </div>
            {editing ? (
                <div className="st-card">
                    <textarea
                        {...AS_TYPED}
                        aria-label="YAML"
                        onChange={(e) => {
                            write(e.target.value);
                        }}
                        spellCheck={false}
                        value={source}
                    />
                    <Btn
                        cls="st-dark"
                        onClick={() => {
                            choose('Design');
                        }}
                    >
                        Check & return to design
                    </Btn>
                </div>
            ) : tab === 'Changes' ? (
                <Changes state={state} />
            ) : (
                <EditorFields doc={doc} update={update} />
            )}
        </section>
    );
}
export function Composer() {
    const state = useComposer();
    const { model, review, disabled, editing, reason } = state;
    const { showReview, doc, name } = model;
    return (
        <div className="study">
            <SourcePicker state={state} />
            {review && sized(doc) && (
                <DraftReview
                    dismiss={() => {
                        showReview(false);
                    }}
                    doc={doc}
                    name={name}
                />
            )}
            {model.saving !== undefined && (
                <DraftSaving
                    dismiss={model.close}
                    made={model.forget}
                    name={name}
                    text={model.saving}
                />
            )}
            <div className="st-compose">
                <Design state={state} />
                <DraftActions disabled={disabled} editing={editing} model={model} reason={reason} />
            </div>
        </div>
    );
}
