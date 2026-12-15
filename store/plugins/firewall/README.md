# firewall

Whether the firewall of macOS is on: `socketfilterfw --setglobalstate on`, its list of apps allowed left as it is.

- An admin effect (`sudo: true`): its one step is named in a Machinefile's plan with its exact command, and runs only through the one authorization the owner gives the plan by day (ADR-027, repo ADR-011, ADR-035, ADR-038). `settings set` refuses it (`settings.admin-step`), the night never runs it.
- Takes `on` alone; taking the setting back turns the firewall off.
- macOS 26 keeps its state in its network extension's settings, `/Library/Preferences/com.apple.networkextension.plist` and `.necp.plist` (seen on a macOS 26.6.2 guest).
