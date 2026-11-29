# menubar

The menu bar of the program, inside the application: the fleet at a glance, with no process of its own.

## Contract

- Owns: the icon, the menu it opens, and the drawing of the documents the engine answers; it lives and ends with the application.
- Imports: `ui`, and the generated types of the documents it draws.
- Imported by: nothing; the window starts it.
