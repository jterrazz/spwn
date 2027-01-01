# Spwn desktop

Spwn helps people run machines on their own devices. The first question on any screen is which machine an action will affect. Show the host, guest and current section in that order. Treat names as labels and stable IDs as the selection.

## Navigation

Home summarizes the fleet. Machines groups guests under their host. Machinefiles brings together personal files, templates, OS images and the editor. Extensions shows capabilities across the fleet. On a device or guest, show only the sections it supports. Settings contains the journal.

## Readings and actions

Identify guest reservations separately from current use. Include the host total and any unknown reserve. Keep the distinction between an idle machine, an unreachable one and a stale reading. A stopped guest must never show its host’s CPU or RAM values.

New machine starts from the current scope. Review the target, image, capacity and effects before committing. Keep drafts in the current window and make export explicit. A saved draft is separate from the installed template.

## Review

Use the shared Graphite roles. Inspect both appearances at narrow and desktop widths. Check keyboard navigation, cancellation, reduced motion and missing data. Stories cover view states. Journeys check interaction and requests to ports. Browser scenarios exercise the assembled desktop with a fixture engine.

## Components

<!-- design:index:start -->

### Screens

- **MachineOverviewView** (`src/screens/machine-overview/machine-overview-view.tsx`): The machine view never fabricates a sample for an unreachable guest. States: Stopped; Partial.

### Organisms

- **CreationPlan** (`src/ui/organisms/creation-plan/creation-plan.tsx`): Review a sequence of effects before committing to a machine. States: Deferred.
- **LoadHistory** (`src/ui/organisms/load-history/load-history.tsx`): A measured value or the reason it is missing. States: Unavailable.
- **MachineIdentity** (`src/ui/organisms/machine-identity/machine-identity.tsx`): The selected machine, its hardware and state. States: Guest; Unknown.
- **MachinefileCard** (`src/ui/organisms/machinefile-card/machinefile-card.tsx`): A machine definition with its system and preview availability. States: Blocked.
- **MemoryAllocation** (`src/ui/organisms/memory-allocation/memory-allocation.tsx`): Reserved memory across a device and its guests. States: Idle; UnknownReserve.
- **MemoryUsage** (`src/ui/organisms/memory-usage/memory-usage.tsx`): A measured value or the reason it is missing. States: Unavailable.

### Molecules

- **Choice** (`src/ui/molecules/choice/choice.tsx`): Reconcile a requested selection with the value approved by the caller. States: Mac.
- **CommandOption** (`src/ui/molecules/command-option/command-option.tsx`): A keyboard-selected result, with a reason when blocked. States: Idle; Blocked.
- **Computer** (`src/ui/molecules/computer/computer.tsx`): Three physical layers identify the host and its guests. States: Linux; MacOS; Stopped.
- **Dots** (`src/ui/molecules/dots/dots.tsx`): An inline list whose separators disappear at a line break. States: Single.
- **MachinePicker** (`src/ui/molecules/machine-picker/machine-picker.tsx`): Switch between one host and its own guests. States: Guest; Empty.
- **MachineStatus** (`src/ui/molecules/machine-status/machine-status.tsx`): The dot always has a readable status. States: Working; Offline; Stopped; Overloaded.
- **OperationLine** (`src/ui/molecules/operation-line/operation-line.tsx`): Relative durations describe stages of an operation. States: Starting; Complete.
- **Stopped** (`src/ui/molecules/stopped/stopped.tsx`): A stopped guest has no live extension measurements. States: Unknown.

### Atoms

- **Ghost** (`src/ui/atoms/ghost/ghost.tsx`): The mascot conveys activity, focus or rest. States: Waiting; Progress; Sleeping.
- **Icon** (`src/ui/atoms/icon/icon.tsx`): Action and extension icons used across the desktop. States: Host; Sun; Arrows; Disk; Key; Ext; Book; Gear; Search; Back; Fwd; Play; Stop; Redo; Term; Trash; Plus; Cube; Shapes; Film; Code; Pen; Calc; Server; Wrench; Copy; Pulse; Chev; Down; Menu; X; Check; Lock; Globe; Moon; Net; Save; Telescope; Chart; Scale; Usersearch; Bug; Servercog; Mem; File; Stack; Machine.
- **Mark** (`src/ui/atoms/mark/mark.tsx`): Monochrome symbols shared by navigation and commands. States: house; pulse; journal; shelf; draft; blocks; device; guest; preferences.
- **Mini** (`src/ui/atoms/mini/mini.tsx`): Compact device silhouette for the machine tree. States: MacOS; Linux.
- **Reading** (`src/ui/atoms/reading/reading.tsx`): Animate changes to a measured number while the window is visible. States: Zero; Memory.

<!-- design:index:end -->
