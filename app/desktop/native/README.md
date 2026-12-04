# native

The process the system runs for the desktop app: it holds the window, the menu bar and their links to the engine, and starts one program, its own engine.

It is the build named Spwn Next, `com.jterrazz.spwn.next`: a window, the menu bar of macOS, and the engine of this tree, started as its child. It installs and updates nothing, and its own code writes no file. The webview macOS lends it writes for it all the same, under the real user's Library whatever `HOME` the app is handed: what the window keeps between launches in `~/Library/WebKit/com.jterrazz.spwn.next`, its caches in `~/Library/Caches/com.jterrazz.spwn.next`, `~/Library/Preferences/com.jterrazz.spwn.next.plist`, and entries named after the app under the user's temporary folder (`/private/var/folders/…`). No option of macOS's webview points those under another `HOME` (WebKit's own processes write them, which the app does not start), so they are accepted as they are (plan amendment 134); what the window keeps is kept apart under the `HOME` the app is handed (`window_asked` says it, `shell/macos.ts` keys by it), so a run in a throwaway `HOME` opens as at first and restores no page another run kept. Remove those folders to leave nothing of the app behind. Closing the window hides it: the process, its menu bar item, its links and its engine live until Quit.

## The engine, a child of the app

At setup the app starts `Contents/Resources/bin/spwn-next internal engine`, the program its bundle carries as a resource, by that absolute path and never one found on the PATH (`src/engine_child.rs`). `../specs/bench/build-next.sh` (the release, Spwn Next) and `build-dev.sh` (Spwn Next Dev, a build of development) build the program from `app/cli` and lay it there. It starts in the system's root, `/`, with an environment of three names: the app's HOME and LANG, and the PATH `/usr/bin:/bin:/usr/sbin:/sbin`; nothing else of the app's environment reaches it, so a `SPWN_` variable exported in the shell that opened the app chooses nothing for the engine, and no `configuration.yaml` of a folder the app was opened from is read. The engine runs on a pipe for its stdin, whose write end the app alone holds, so it ends whatever way the app ends: a `kill -9` of the app closes the pipe, and the engine is gone within 2 s. At the exit of the app it is sent SIGTERM, and killed if it still runs 5 s later. Quit Spwn, in the menu bar, first asks the engine `engine.quit`, confirmed and with no `--stop-machines`, so every machine keeps running, then exits. A build run outside its bundle, as `cargo run` runs it, finds no program and starts none.

WebKit, which draws the page, writes too, under the same identifier: `~/Library/WebKit/com.jterrazz.spwn.next/` and `~/Library/Caches/com.jterrazz.spwn.next/`.

`src/footprint_test.rs` reads the sources of the process, the panel's Swift among them, for the words that start a program or write, move or remove a file: one module, `src/engine_child.rs`, starts one program, once. It proves no more: not a socket bound, not what a dependency or a plugin of Tauri does, not what the built application leaves on a Mac.

| File                     | Is                                                                                                                  |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `src/main.rs`            | the entry: the window, the commands to the engine, the engine and the menu bar started                              |
| `src/engine_child.rs`    | the engine of the bundle, started as a child on a stdin pipe, ended by SIGTERM then a kill, and asked to quit       |
| `src/next.rs`            | the commands of the window to the engine: one connection per call to the engine's socket, the calls it lets through |
| `src/link.rs`            | a connection to the engine's socket, given up after a limit when the engine accepts nothing                         |
| `src/window.rs`          | the window shown once its page has drawn, or after a cap, and hidden when it is closed                              |
| `src/menubar.rs`         | the menu bar's door to the engine: its five calls, each one line to the engine's socket, or a story of its suite    |
| `src/notices.rs`         | the watch `engine.notices`, asked of the engine's socket while the app runs, each notice handed to the Mac to post  |
| `macos/menubar/`         | the menu bar of macOS in Swift, linked into the process: the status item and its glass panel                        |
| `macos/menubar/stories/` | the panel's suite: each story what the engine answered, and beside it every word the panel draws of it              |
| `build.rs`               | the panel built, and the table of its stories                                                                       |
| `tauri.conf.json`        | the name, the identifier and the window of the application                                                          |

## The menu bar

The menu bar is a part of the one app, in its process: the Swift library is built by `build.rs` on macOS and started from the setup of the app, on its main thread, in the same application as the window. It shows one item, whose words a reader of the screen hears name the app, and a panel of untinted glass under it.

The panel draws what the engine answers to `engine.status`, `needs.list` and `overview.read`, and asks `needs.fix` and `needs.clear` by a need's id; `src/menubar.rs` refuses any other call. It ranks, colours and judges nothing: the engine's order and tone are kept, an answer with a word the panel does not read is said foreign and never drawn as stopped, and a fix is offered only for a need this Mac read that carries one. No need's call is ever drawn. It reads the engine when the app starts, at each opening, after each act, and every 30 seconds.

Its suite is its stories and the panel's placements under its item, run on a Mac by `swift run -c release menubar-stories` in `macos/menubar/` (`--write` rewrites the drawings). A build of development draws one with `--menubar <story>`, and opens the panel at once with `--menubar-open`; a release reads no word, holds no story, and draws the engine alone.

## The notifications

The app posts what the engine tells the owner of, and judges none of it: `src/notices.rs` asks the watch `engine.notices` of the engine's socket, and hands each notice of a known kind, a long act that ended or a new need, to `Notices.swift`, which posts it through `UNUserNotificationCenter` in the engine's words. It posts only while macOS says the app may (allowed, or delivered quietly). The app asks that permission in one place, `Notices.ask`, so macOS shows its prompt and lists Spwn Next under Notifications: the command `notices_allow`, which the window invokes through its shell when the owner presses Allow for Notifications, reaches it, and nothing else does, at launch or on its own (`src/footprint_test.rs`). The answer is the owner's. The watch lives while the app runs and is asked again 5 seconds after it ends; once the app quits, nothing is told, since no part of Spwn runs in the background. A build of development posts one notice of its own with `--notice <words>`, through the same path.

Since the app starts its engine, the notices come from that engine. Still false: only the demo's window reaches the ask: the engine declares no Permissions page, its process refuses `permissions.ask` (PAGES-DECLARE), and the window over it draws its Guide and its Settings itself, every permission there "Not read" and every Ask drawn closed, saying what it waits for; no page it draws offers a press its process refuses (`app/desktop/src/infrastructure/outbound/around/__tests__/framed.test.ts`). Still an outline, this page alone: the update, and what signs the application. The Linux side is an outline of an outline: nothing ships a Linux desktop, and the menu bar is of macOS alone.
