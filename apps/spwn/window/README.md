# window

The window of the program: it asks a machine for its tabs and draws each with the display its tab names.

## Owns

- `src/window.ts`: the asking, and the frame a display is drawn in.
- `src/displays.generated.ts`: every display this build draws, written from the list of the program.

## Never

- The name of a display written by hand: a tab carries it, as an open string.
- A rule, or a request a display makes itself: a display is given its document.
- A value of its own environment: the engine gives it the configuration.
