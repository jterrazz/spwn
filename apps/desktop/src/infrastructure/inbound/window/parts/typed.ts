// invariant: a name is read as it is typed: macOS neither puts a capital in it, corrects it nor covers what is under it
// invariant: with what it would have written.
export const AS_TYPED = {
    autoCapitalize: 'off',
    autoComplete: 'off',
    autoCorrect: 'off',
    spellCheck: false,
} as const;
