# restart-after-power-cut

Whether a Mac starts again by itself once the power comes back after a cut: `systemsetup -setrestartpowerfailure on`.

- An admin effect (`sudo: true`): its one step is named in a Machinefile's plan with its exact command, and runs only through the one authorization the owner gives the plan by day (ADR-027, repo ADR-011, ADR-035, ADR-038). `settings set` refuses it (`settings.admin-step`), the night never runs it.
- Takes `on` alone; taking the setting back turns it off.
- A Mac that cannot restart after a cut, a virtual one among them, answers `Not supported on this machine` with exit 1, and the step stops there (seen on a macOS 26.6.2 guest).
