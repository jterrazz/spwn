# never-sleeps

Whether a Mac never sleeps, for a Mac that hosts machines and is never off: `pmset -a sleep 0`, on every power source, its display left to sleep as it does.

- An admin effect (`sudo: true`): its one step is named in a Machinefile's plan with its exact command, and runs only through the one authorization the owner gives the plan by day (ADR-027, repo ADR-011, ADR-035, ADR-038). `settings set` refuses it (`settings.admin-step`), the night never runs it.
- Takes `on` alone; taking the setting back gives the Mac one minute idle before it sleeps, `pmset -a sleep 1`.
- Writes `/Library/Preferences/com.apple.PowerManagement.plist`, as `pmset` keeps it (seen on macOS 26.6.2).
