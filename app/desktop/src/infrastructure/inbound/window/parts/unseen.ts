// invariant: what moves or ticks asks here only: the page alone cannot know a native window covered or locked.
export function unseen(): boolean {
    return document.hidden || document.documentElement.classList.contains('window-paused');
}

export function onSeen(changed: () => void): () => void {
    document.addEventListener('visibilitychange', changed);
    document.addEventListener('spwn-window-change', changed);
    return () => {
        document.removeEventListener('visibilitychange', changed);
        document.removeEventListener('spwn-window-change', changed);
    };
}
