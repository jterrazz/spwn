// value: why a folder is not read: nothing stands at its path, macOS keeps the app out, the rights of the person do,
// value: others can change it, another user owns it, a link is in its place or in it, its path leads elsewhere now, it is
// value: a file, or a place Spwn never opens, or another cause, in the engine's words.
export type Unheard =
    | { readonly kind: 'other'; readonly said: string }
    | {
          readonly kind:
              | 'another'
              | 'closed'
              | 'file'
              | 'link'
              | 'macos'
              | 'missing'
              | 'moved'
              | 'others'
              | 'rights';
      };
