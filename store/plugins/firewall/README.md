# firewall

Whether the firewall of macOS is on: `socketfilterfw --setglobalstate on`, its list of apps allowed left as it is.

- An admin effect (`sudo: true`): its one step is named in a Machinefile's plan with its exact command, and runs only through the one authorization the owner gives the plan by day (ADR-027, repo ADR-011, ADR-035, ADR-038). `spwn settings set` refuses it (`settings.admin-step`), the night never runs it.
- Takes `on` alone. The first set keeps whether the firewall was on (`--getglobalstate`) in `/var/db/spwn/settings/firewall.before`; taking the setting back turns it off only where it was off before Spwn and still holds Spwn's value (`State = 1`), so a firewall he had on stays on, and one he set to block all since stays blocking all.
- macOS 26 keeps its state in its network extension's settings, `/Library/Preferences/com.apple.networkextension.plist` and `.necp.plist` (seen on a macOS 26.6.2 guest).
