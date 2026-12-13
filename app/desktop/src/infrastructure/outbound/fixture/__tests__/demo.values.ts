// value: the values of the demo's fixture (demo v9 final, src/js/data.js, state.js, p-fleet.js), evaluated by the
// value: demo's own code at 2026-12-13 14:00 and copied here; every instant is said as its distance from that hour.
export const DEMO = {
    "needs": [
        {
            "id": "silent",
            "band": "now",
            "where": "tmp-desktop1-build",
            "text": "stopped answering",
            "sub": "Spwn has not heard from it since 12:28. A restart usually fixes this.",
            "verb": "Restart…",
            "do": "restart:tmp-desktop1-build"
        },
        {
            "id": "github",
            "band": "now",
            "where": "development-linux",
            "text": "signed out of GitHub",
            "sub": "Since yesterday, pushing code from it fails.",
            "verb": "Sign in…",
            "do": "signin:development-linux"
        },
        {
            "id": "disk",
            "band": "now",
            "where": "mac-mini",
            "text": "its disk is 86 % full",
            "sub": "41 GB can be freed: an unused system image and a leftover disk.",
            "verb": "Free space…",
            "do": "free:mac-mini",
            "alt": [
                "See what",
                "machine/mac-mini/storage"
            ]
        },
        {
            "id": "drift",
            "band": "will",
            "where": "development-macos",
            "text": "2 programs differ",
            "sub": "Node is behind and xcodes is missing.",
            "verb": "Apply 2 changes…",
            "do": "apply:development-macos",
            "alt": [
                "See what differs",
                "machine/development-macos/machinefile"
            ]
        },
        {
            "id": "img",
            "band": "will",
            "where": "mac-mini",
            "text": "its macOS system image is 9 days old",
            "sub": "New machines would start 9 days behind. No existing machine changes.",
            "verb": "Update…",
            "do": "imgupdate"
        },
        {
            "id": "os",
            "band": "will",
            "where": "macbook-pro",
            "text": "macOS 26.2 waits to be installed",
            "sub": "Spwn does not install macOS updates.",
            "loc": "In System Settings › General › Software Update"
        },
        {
            "id": "bench",
            "band": "wait",
            "where": "tmp-bench4",
            "text": "deleted tonight at 03:00",
            "sub": "A build bench older than a day is deleted by Nightly upkeep.",
            "verb": "Keep it…",
            "do": "keep:tmp-bench4"
        }
    ],
    "health": {
        "mac-mini": [
            {
                "area": "Security",
                "id": "filevault",
                "name": "FileVault",
                "want": "On",
                "check": "fdesetup status",
                "state": "pass",
                "have": "On",
                "at": -120000,
                "res": {
                    "where": "System Settings › Privacy & Security › FileVault"
                }
            },
            {
                "area": "Security",
                "id": "firewall",
                "name": "Firewall",
                "want": "On, stealth mode",
                "check": "socketfilterfw --getglobalstate",
                "state": "pass",
                "have": "On, stealth mode",
                "at": -120000,
                "res": {
                    "where": "System Settings › Network › Firewall"
                }
            },
            {
                "area": "Security",
                "id": "login",
                "name": "Remote login",
                "want": "Key only",
                "check": "sshd -T",
                "state": "pass",
                "have": "Key only",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Security",
                "id": "gatekeeper",
                "name": "Gatekeeper",
                "want": "On",
                "check": "spctl --status",
                "state": "pass",
                "have": "On",
                "at": -120000,
                "res": {
                    "where": "System Settings › Privacy & Security"
                }
            },
            {
                "area": "System",
                "id": "updates",
                "name": "macOS updates",
                "want": "Installed within 7 days",
                "check": "softwareupdate --list",
                "state": "pass",
                "have": "Installed within 7 days",
                "at": -120000,
                "res": {
                    "where": "System Settings › General › Software Update"
                }
            },
            {
                "area": "System",
                "id": "awake",
                "name": "Stays awake",
                "want": "While machines run",
                "check": "pmset -g assertions",
                "state": "pass",
                "have": "While machines run",
                "at": -120000,
                "res": {
                    "where": "its Keep awake tab",
                    "tab": "awake"
                }
            },
            {
                "area": "System",
                "id": "diskfree",
                "name": "Free disk",
                "want": "At least 15 %",
                "check": "df -h /",
                "state": "fail",
                "have": "14 % free",
                "at": -120000,
                "res": {
                    "verb": "Free space"
                }
            },
            {
                "area": "Programs",
                "id": "p:Spwn engine",
                "name": "Spwn engine",
                "want": "1.0",
                "check": "spwn --version",
                "state": "pass",
                "have": "1.0",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:Tailscale",
                "name": "Tailscale",
                "want": "1.80",
                "check": "tailscale --version",
                "state": "pass",
                "have": "1.80",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            }
        ],
        "development-linux": [
            {
                "area": "Security",
                "id": "encryption",
                "name": "Disk encryption",
                "want": "On",
                "check": "cryptsetup status",
                "state": "pass",
                "have": "On",
                "at": -120000,
                "res": {
                    "verb": "Rebuild"
                }
            },
            {
                "area": "Security",
                "id": "firewall",
                "name": "Firewall",
                "want": "Tailnet only",
                "check": "ufw status",
                "state": "pass",
                "have": "Tailnet only",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Security",
                "id": "login",
                "name": "Sign-in",
                "want": "SSH key only",
                "check": "sshd -T",
                "state": "pass",
                "have": "SSH key only",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "System",
                "id": "updates",
                "name": "Security updates",
                "want": "Automatic",
                "check": "unattended-upgrades --dry-run",
                "state": "pass",
                "have": "Automatic",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:git",
                "name": "git",
                "want": "2.47",
                "check": "git --version",
                "state": "pass",
                "have": "2.47",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:GitHub CLI",
                "name": "GitHub CLI",
                "want": "latest",
                "check": "github --version",
                "state": "pass",
                "have": "latest",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:Node",
                "name": "Node",
                "want": "latest 24",
                "check": "node --version",
                "state": "pass",
                "have": "latest 24",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:Bun",
                "name": "Bun",
                "want": "1.3",
                "check": "bun --version",
                "state": "pass",
                "have": "1.3",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:uv",
                "name": "uv",
                "want": "0.5",
                "check": "uv --version",
                "state": "pass",
                "have": "0.5",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:Docker",
                "name": "Docker",
                "want": "27",
                "check": "docker --version",
                "state": "pass",
                "have": "27",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:Claude Code",
                "name": "Claude Code",
                "want": "latest",
                "check": "claude --version",
                "state": "pass",
                "have": "latest",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Accounts",
                "id": "github",
                "name": "GitHub",
                "want": "Signed in, from the vault",
                "check": "gh auth status",
                "state": "fail",
                "have": "Signed out since yesterday",
                "at": -120000,
                "res": {
                    "verb": "Sign in"
                }
            },
            {
                "area": "Accounts",
                "id": "acct:npm",
                "name": "npm",
                "want": "Signed in, from the vault",
                "check": "spwn accounts status npm",
                "state": "pass",
                "have": "Signed in, from the vault",
                "at": -120000,
                "res": {
                    "verb": "Sign in"
                }
            },
            {
                "area": "Accounts",
                "id": "acct:model",
                "name": "Model provider",
                "want": "Signed in, from the vault",
                "check": "spwn accounts status model",
                "state": "pass",
                "have": "Signed in, from the vault",
                "at": -120000,
                "res": {
                    "verb": "Sign in"
                }
            },
            {
                "area": "Its work",
                "id": "w:docker",
                "name": "Docker",
                "want": "Answers",
                "check": "docker info",
                "state": "pass",
                "have": "Answers",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Its work",
                "id": "w:egress",
                "name": "Outbound network",
                "want": "Listed hosts only",
                "check": "spwn egress --check",
                "state": "pass",
                "have": "Listed hosts only",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            }
        ],
        "development-macos": [
            {
                "area": "Security",
                "id": "filevault",
                "name": "FileVault",
                "want": "On",
                "check": "fdesetup status",
                "state": "pass",
                "have": "On",
                "at": -120000,
                "res": {
                    "where": "System Settings › Privacy & Security › FileVault"
                }
            },
            {
                "area": "Security",
                "id": "firewall",
                "name": "Firewall",
                "want": "On, stealth mode",
                "check": "socketfilterfw --getglobalstate",
                "state": "pass",
                "have": "On, stealth mode",
                "at": -120000,
                "res": {
                    "where": "System Settings › Network › Firewall"
                }
            },
            {
                "area": "Security",
                "id": "login",
                "name": "Remote login",
                "want": "Key only",
                "check": "sshd -T",
                "state": "pass",
                "have": "Key only",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Security",
                "id": "gatekeeper",
                "name": "Gatekeeper",
                "want": "On",
                "check": "spctl --status",
                "state": "pass",
                "have": "On",
                "at": -120000,
                "res": {
                    "where": "System Settings › Privacy & Security"
                }
            },
            {
                "area": "System",
                "id": "updates",
                "name": "macOS updates",
                "want": "Installed within 7 days",
                "check": "softwareupdate --list",
                "state": "pass",
                "have": "Installed within 7 days",
                "at": -120000,
                "res": {
                    "where": "System Settings › General › Software Update"
                }
            },
            {
                "area": "Programs",
                "id": "p:Node",
                "name": "Node",
                "want": "24.11.1",
                "check": "node --version",
                "state": "fail",
                "have": "24.10",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:xcodes",
                "name": "xcodes",
                "want": "1.6",
                "check": "xcodes --version",
                "state": "fail",
                "have": "missing",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:GitHub CLI",
                "name": "GitHub CLI",
                "want": "latest",
                "check": "github --version",
                "state": "pass",
                "have": "latest",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:Claude Code",
                "name": "Claude Code",
                "want": "latest",
                "check": "claude --version",
                "state": "pass",
                "have": "latest",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Accounts",
                "id": "github",
                "name": "GitHub",
                "want": "Signed in, from the vault",
                "check": "gh auth status",
                "state": "pass",
                "have": "Signed in, from the vault",
                "at": -120000,
                "res": {
                    "verb": "Sign in"
                }
            }
        ],
        "tmp-bench4": [
            {
                "area": "Security",
                "id": "encryption",
                "name": "Disk encryption",
                "want": "On",
                "check": "cryptsetup status",
                "state": "pass",
                "have": "On",
                "at": -120000,
                "res": {
                    "verb": "Rebuild"
                }
            },
            {
                "area": "Security",
                "id": "firewall",
                "name": "Firewall",
                "want": "Tailnet only",
                "check": "ufw status",
                "state": "pass",
                "have": "Tailnet only",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Security",
                "id": "login",
                "name": "Sign-in",
                "want": "SSH key only",
                "check": "sshd -T",
                "state": "pass",
                "have": "SSH key only",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "System",
                "id": "updates",
                "name": "Security updates",
                "want": "Automatic",
                "check": "unattended-upgrades --dry-run",
                "state": "pass",
                "have": "Automatic",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:Node",
                "name": "Node",
                "want": "latest 24",
                "check": "node --version",
                "state": "pass",
                "have": "latest 24",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:Bun",
                "name": "Bun",
                "want": "1.3",
                "check": "bun --version",
                "state": "pass",
                "have": "1.3",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:Docker",
                "name": "Docker",
                "want": "27",
                "check": "docker --version",
                "state": "pass",
                "have": "27",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            }
        ],
        "tmp-desktop1-build": [
            {
                "area": "Security",
                "id": "encryption",
                "name": "Disk encryption",
                "want": "On",
                "check": "cryptsetup status",
                "state": "unread",
                "have": "On",
                "at": -5520000,
                "res": {
                    "verb": "Rebuild"
                }
            },
            {
                "area": "Security",
                "id": "firewall",
                "name": "Firewall",
                "want": "Tailnet only",
                "check": "ufw status",
                "state": "unread",
                "have": "Tailnet only",
                "at": -5520000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Security",
                "id": "login",
                "name": "Sign-in",
                "want": "SSH key only",
                "check": "sshd -T",
                "state": "unread",
                "have": "SSH key only",
                "at": -5520000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "System",
                "id": "updates",
                "name": "Security updates",
                "want": "Automatic",
                "check": "unattended-upgrades --dry-run",
                "state": "unread",
                "have": "Automatic",
                "at": -5520000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:Node",
                "name": "Node",
                "want": "latest 24",
                "check": "node --version",
                "state": "unread",
                "have": "latest 24",
                "at": -5520000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:Bun",
                "name": "Bun",
                "want": "1.3",
                "check": "bun --version",
                "state": "unread",
                "have": "1.3",
                "at": -5520000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:Docker",
                "name": "Docker",
                "want": "27",
                "check": "docker --version",
                "state": "unread",
                "have": "27",
                "at": -5520000,
                "res": {
                    "verb": "Apply"
                }
            }
        ],
        "macbook-pro": [
            {
                "area": "Security",
                "id": "filevault",
                "name": "FileVault",
                "want": "On",
                "check": "fdesetup status",
                "state": "pass",
                "have": "On",
                "at": -120000,
                "res": {
                    "where": "System Settings › Privacy & Security › FileVault"
                }
            },
            {
                "area": "Security",
                "id": "firewall",
                "name": "Firewall",
                "want": "On, stealth mode",
                "check": "socketfilterfw --getglobalstate",
                "state": "pass",
                "have": "On, stealth mode",
                "at": -120000,
                "res": {
                    "where": "System Settings › Network › Firewall"
                }
            },
            {
                "area": "Security",
                "id": "login",
                "name": "Remote login",
                "want": "Key only",
                "check": "sshd -T",
                "state": "pass",
                "have": "Key only",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Security",
                "id": "gatekeeper",
                "name": "Gatekeeper",
                "want": "On",
                "check": "spctl --status",
                "state": "pass",
                "have": "On",
                "at": -120000,
                "res": {
                    "where": "System Settings › Privacy & Security"
                }
            },
            {
                "area": "System",
                "id": "updates",
                "name": "macOS updates",
                "want": "Installed within 7 days",
                "check": "softwareupdate --list",
                "state": "fail",
                "have": "macOS 26.2 waits since Dec 9",
                "at": -120000,
                "res": {
                    "where": "System Settings › General › Software Update"
                }
            },
            {
                "area": "System",
                "id": "awake",
                "name": "Stays awake",
                "want": "While machines run",
                "check": "pmset -g assertions",
                "state": "pass",
                "have": "While machines run",
                "at": -120000,
                "res": {
                    "where": "its Keep awake tab",
                    "tab": "awake"
                }
            },
            {
                "area": "System",
                "id": "diskfree",
                "name": "Free disk",
                "want": "At least 15 %",
                "check": "df -h /",
                "state": "pass",
                "have": "At least 15 %",
                "at": -120000,
                "res": {
                    "verb": "Free space"
                }
            },
            {
                "area": "Programs",
                "id": "p:Spwn engine",
                "name": "Spwn engine",
                "want": "1.0",
                "check": "spwn --version",
                "state": "pass",
                "have": "1.0",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:Tailscale",
                "name": "Tailscale",
                "want": "1.80",
                "check": "tailscale --version",
                "state": "pass",
                "have": "1.80",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            }
        ],
        "web-server": [
            {
                "area": "Security",
                "id": "encryption",
                "name": "Disk encryption",
                "want": "On",
                "check": "cryptsetup status",
                "state": "pass",
                "have": "On",
                "at": -120000,
                "res": {
                    "verb": "Rebuild"
                }
            },
            {
                "area": "Security",
                "id": "firewall",
                "name": "Firewall",
                "want": "Tailnet only",
                "check": "ufw status",
                "state": "pass",
                "have": "Tailnet only",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Security",
                "id": "login",
                "name": "Sign-in",
                "want": "SSH key only",
                "check": "sshd -T",
                "state": "pass",
                "have": "SSH key only",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "System",
                "id": "updates",
                "name": "Security updates",
                "want": "Automatic",
                "check": "unattended-upgrades --dry-run",
                "state": "pass",
                "have": "Automatic",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:Caddy",
                "name": "Caddy",
                "want": "2.8",
                "check": "caddy --version",
                "state": "pass",
                "have": "2.8",
                "at": -120000,
                "res": {
                    "verb": "Apply"
                }
            }
        ],
        "mac-mini-old": [
            {
                "area": "Security",
                "id": "filevault",
                "name": "FileVault",
                "want": "On",
                "check": "fdesetup status",
                "state": "unread",
                "have": "On",
                "at": -259200000,
                "res": {
                    "where": "System Settings › Privacy & Security › FileVault"
                }
            },
            {
                "area": "Security",
                "id": "firewall",
                "name": "Firewall",
                "want": "On, stealth mode",
                "check": "socketfilterfw --getglobalstate",
                "state": "unread",
                "have": "On, stealth mode",
                "at": -259200000,
                "res": {
                    "where": "System Settings › Network › Firewall"
                }
            },
            {
                "area": "Security",
                "id": "login",
                "name": "Remote login",
                "want": "Key only",
                "check": "sshd -T",
                "state": "unread",
                "have": "Key only",
                "at": -259200000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Security",
                "id": "gatekeeper",
                "name": "Gatekeeper",
                "want": "On",
                "check": "spctl --status",
                "state": "unread",
                "have": "On",
                "at": -259200000,
                "res": {
                    "where": "System Settings › Privacy & Security"
                }
            },
            {
                "area": "System",
                "id": "updates",
                "name": "macOS updates",
                "want": "Installed within 7 days",
                "check": "softwareupdate --list",
                "state": "unread",
                "have": "Installed within 7 days",
                "at": -259200000,
                "res": {
                    "where": "System Settings › General › Software Update"
                }
            },
            {
                "area": "System",
                "id": "awake",
                "name": "Stays awake",
                "want": "While machines run",
                "check": "pmset -g assertions",
                "state": "unread",
                "have": "While machines run",
                "at": -259200000,
                "res": {
                    "where": "its Keep awake tab",
                    "tab": "awake"
                }
            },
            {
                "area": "System",
                "id": "diskfree",
                "name": "Free disk",
                "want": "At least 15 %",
                "check": "df -h /",
                "state": "unread",
                "have": "At least 15 %",
                "at": -259200000,
                "res": {
                    "verb": "Free space"
                }
            },
            {
                "area": "Programs",
                "id": "p:Spwn engine",
                "name": "Spwn engine",
                "want": "1.0",
                "check": "spwn --version",
                "state": "unread",
                "have": "1.0",
                "at": -259200000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:Tailscale",
                "name": "Tailscale",
                "want": "1.80",
                "check": "tailscale --version",
                "state": "unread",
                "have": "1.80",
                "at": -259200000,
                "res": {
                    "verb": "Apply"
                }
            }
        ],
        "studio-infrastructure": [
            {
                "area": "Security",
                "id": "encryption",
                "name": "Disk encryption",
                "want": "On",
                "check": "cryptsetup status",
                "state": "unread",
                "have": "On",
                "at": -259200000,
                "res": {
                    "verb": "Rebuild"
                }
            },
            {
                "area": "Security",
                "id": "firewall",
                "name": "Firewall",
                "want": "Tailnet only",
                "check": "ufw status",
                "state": "unread",
                "have": "Tailnet only",
                "at": -259200000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Security",
                "id": "login",
                "name": "Sign-in",
                "want": "SSH key only",
                "check": "sshd -T",
                "state": "unread",
                "have": "SSH key only",
                "at": -259200000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "System",
                "id": "updates",
                "name": "Security updates",
                "want": "Automatic",
                "check": "unattended-upgrades --dry-run",
                "state": "unread",
                "have": "Automatic",
                "at": -259200000,
                "res": {
                    "verb": "Apply"
                }
            },
            {
                "area": "Programs",
                "id": "p:Caddy",
                "name": "Caddy",
                "want": "2.8",
                "check": "caddy --version",
                "state": "unread",
                "have": "2.8",
                "at": -259200000,
                "res": {
                    "verb": "Apply"
                }
            }
        ]
    },
    "agg": [
        {
            "k": "programs",
            "area": "Programs",
            "name": "Programs at their declared version",
            "mf": [
                "Spwn device",
                "Software developer's computer",
                "macOS app developer's computer",
                "Build bench",
                "Small web server"
            ],
            "fail": [
                "development-macos"
            ],
            "pass": [
                "mac-mini",
                "development-linux",
                "tmp-bench4",
                "macbook-pro",
                "web-server"
            ],
            "unread": [
                "tmp-desktop1-build",
                "mac-mini-old",
                "studio-infrastructure"
            ]
        },
        {
            "k": "updates",
            "area": "System",
            "name": "macOS updates",
            "mf": [
                "Spwn device",
                "Software developer's computer",
                "macOS app developer's computer",
                "Build bench",
                "Small web server"
            ],
            "fail": [
                "macbook-pro"
            ],
            "pass": [
                "mac-mini",
                "development-linux",
                "development-macos",
                "tmp-bench4",
                "web-server"
            ],
            "unread": [
                "tmp-desktop1-build",
                "mac-mini-old",
                "studio-infrastructure"
            ]
        },
        {
            "k": "diskfree",
            "area": "System",
            "name": "Free disk",
            "mf": [
                "Spwn device"
            ],
            "fail": [
                "mac-mini"
            ],
            "pass": [
                "macbook-pro"
            ],
            "unread": [
                "mac-mini-old"
            ]
        },
        {
            "k": "github",
            "area": "Accounts",
            "name": "GitHub",
            "mf": [
                "Software developer's computer",
                "macOS app developer's computer"
            ],
            "fail": [
                "development-linux"
            ],
            "pass": [
                "development-macos"
            ],
            "unread": []
        },
        {
            "k": "firewall",
            "area": "Security",
            "name": "Firewall",
            "mf": [
                "Spwn device",
                "Software developer's computer",
                "macOS app developer's computer",
                "Build bench",
                "Small web server"
            ],
            "fail": [],
            "pass": [
                "mac-mini",
                "development-linux",
                "development-macos",
                "tmp-bench4",
                "macbook-pro",
                "web-server"
            ],
            "unread": [
                "tmp-desktop1-build",
                "mac-mini-old",
                "studio-infrastructure"
            ]
        },
        {
            "k": "login",
            "area": "Security",
            "name": "Remote login",
            "mf": [
                "Spwn device",
                "Software developer's computer",
                "macOS app developer's computer",
                "Build bench",
                "Small web server"
            ],
            "fail": [],
            "pass": [
                "mac-mini",
                "development-linux",
                "development-macos",
                "tmp-bench4",
                "macbook-pro",
                "web-server"
            ],
            "unread": [
                "tmp-desktop1-build",
                "mac-mini-old",
                "studio-infrastructure"
            ]
        },
        {
            "k": "encryption",
            "area": "Security",
            "name": "Disk encryption",
            "mf": [
                "Software developer's computer",
                "Build bench",
                "Small web server"
            ],
            "fail": [],
            "pass": [
                "development-linux",
                "tmp-bench4",
                "web-server"
            ],
            "unread": [
                "tmp-desktop1-build",
                "studio-infrastructure"
            ]
        },
        {
            "k": "filevault",
            "area": "Security",
            "name": "FileVault",
            "mf": [
                "Spwn device",
                "macOS app developer's computer"
            ],
            "fail": [],
            "pass": [
                "mac-mini",
                "development-macos",
                "macbook-pro"
            ],
            "unread": [
                "mac-mini-old"
            ]
        },
        {
            "k": "gatekeeper",
            "area": "Security",
            "name": "Gatekeeper",
            "mf": [
                "Spwn device",
                "macOS app developer's computer"
            ],
            "fail": [],
            "pass": [
                "mac-mini",
                "development-macos",
                "macbook-pro"
            ],
            "unread": [
                "mac-mini-old"
            ]
        },
        {
            "k": "awake",
            "area": "System",
            "name": "Stays awake",
            "mf": [
                "Spwn device"
            ],
            "fail": [],
            "pass": [
                "mac-mini",
                "macbook-pro"
            ],
            "unread": [
                "mac-mini-old"
            ]
        },
        {
            "k": "acct:npm",
            "area": "Accounts",
            "name": "npm",
            "mf": [
                "Software developer's computer"
            ],
            "fail": [],
            "pass": [
                "development-linux"
            ],
            "unread": []
        },
        {
            "k": "acct:model",
            "area": "Accounts",
            "name": "Model provider",
            "mf": [
                "Software developer's computer"
            ],
            "fail": [],
            "pass": [
                "development-linux"
            ],
            "unread": []
        },
        {
            "k": "w:docker",
            "area": "Its work",
            "name": "Docker",
            "mf": [
                "Software developer's computer"
            ],
            "fail": [],
            "pass": [
                "development-linux"
            ],
            "unread": []
        },
        {
            "k": "w:egress",
            "area": "Its work",
            "name": "Outbound network",
            "mf": [
                "Software developer's computer"
            ],
            "fail": [],
            "pass": [
                "development-linux"
            ],
            "unread": []
        }
    ],
    "fleet": {
        "n": 43,
        "pass": 39,
        "fail": 4,
        "fm": 4,
        "unread": 3,
        "line": "4 checks fail on 4 machines · 3 machines can't be checked"
    },
    "count": {
        "all": 9,
        "unread": 3,
        "fail": 4,
        "ok": 2
    },
    "resolve": {
        "passwords": {
            "mac-mini": {
                "v": "One vault, 14 items",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "One vault, 14 items"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    }
                ],
                "w": 0
            },
            "development-linux": {
                "v": "One vault, 14 items",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "One vault, 14 items"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "development-linux",
                        "v": null
                    }
                ],
                "w": 0
            },
            "development-macos": {
                "v": "One vault, 14 items",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "One vault, 14 items"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "development-macos",
                        "v": null
                    }
                ],
                "w": 0
            },
            "tmp-bench4": {
                "v": "One vault, 14 items",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "One vault, 14 items"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "tmp-bench4",
                        "v": null
                    }
                ],
                "w": 0
            },
            "tmp-desktop1-build": {
                "v": "One vault, 14 items",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "One vault, 14 items"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "tmp-desktop1-build",
                        "v": null
                    }
                ],
                "w": 0
            },
            "macbook-pro": {
                "v": "One vault, 14 items",
                "from": "all",
                "k": "all",
                "h": "macbook-pro",
                "chain": [
                    {
                        "k": "all",
                        "v": "One vault, 14 items"
                    },
                    {
                        "k": "host:macbook-pro",
                        "v": null
                    }
                ],
                "w": 0
            },
            "web-server": {
                "v": "One vault, 14 items",
                "from": "all",
                "k": "all",
                "h": "macbook-pro",
                "chain": [
                    {
                        "k": "all",
                        "v": "One vault, 14 items"
                    },
                    {
                        "k": "host:macbook-pro",
                        "v": null
                    },
                    {
                        "k": "web-server",
                        "v": null
                    }
                ],
                "w": 0
            },
            "mac-mini-old": {
                "v": "One vault, 14 items",
                "from": "all",
                "k": "all",
                "h": "mac-mini-old",
                "chain": [
                    {
                        "k": "all",
                        "v": "One vault, 14 items"
                    },
                    {
                        "k": "host:mac-mini-old",
                        "v": null
                    }
                ],
                "w": 0
            },
            "studio-infrastructure": {
                "v": "One vault, 14 items",
                "from": "all",
                "k": "all",
                "h": "mac-mini-old",
                "chain": [
                    {
                        "k": "all",
                        "v": "One vault, 14 items"
                    },
                    {
                        "k": "host:mac-mini-old",
                        "v": null
                    },
                    {
                        "k": "studio-infrastructure",
                        "v": null
                    }
                ],
                "w": 0
            }
        },
        "accounts": {
            "mac-mini": {
                "v": "GitHub and npm, from the vault",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "GitHub and npm, from the vault"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    }
                ],
                "w": 0
            },
            "development-linux": {
                "v": "Its own GitHub sign-in",
                "from": "here",
                "k": "development-linux",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "GitHub and npm, from the vault"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "development-linux",
                        "v": "Its own GitHub sign-in"
                    }
                ],
                "w": 2
            },
            "development-macos": {
                "v": "GitHub and npm, from the vault",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "GitHub and npm, from the vault"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "development-macos",
                        "v": null
                    }
                ],
                "w": 0
            },
            "tmp-bench4": {
                "v": "None: a bench signs in to nothing",
                "from": "here",
                "k": "tmp-bench4",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "GitHub and npm, from the vault"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "tmp-bench4",
                        "v": "None: a bench signs in to nothing"
                    }
                ],
                "w": 2
            },
            "tmp-desktop1-build": {
                "v": "None: a bench signs in to nothing",
                "from": "here",
                "k": "tmp-desktop1-build",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "GitHub and npm, from the vault"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "tmp-desktop1-build",
                        "v": "None: a bench signs in to nothing"
                    }
                ],
                "w": 2
            },
            "macbook-pro": {
                "v": "GitHub and npm, from the vault",
                "from": "all",
                "k": "all",
                "h": "macbook-pro",
                "chain": [
                    {
                        "k": "all",
                        "v": "GitHub and npm, from the vault"
                    },
                    {
                        "k": "host:macbook-pro",
                        "v": null
                    }
                ],
                "w": 0
            },
            "web-server": {
                "v": "GitHub and npm, from the vault",
                "from": "all",
                "k": "all",
                "h": "macbook-pro",
                "chain": [
                    {
                        "k": "all",
                        "v": "GitHub and npm, from the vault"
                    },
                    {
                        "k": "host:macbook-pro",
                        "v": null
                    },
                    {
                        "k": "web-server",
                        "v": null
                    }
                ],
                "w": 0
            },
            "mac-mini-old": {
                "v": "GitHub and npm, from the vault",
                "from": "all",
                "k": "all",
                "h": "mac-mini-old",
                "chain": [
                    {
                        "k": "all",
                        "v": "GitHub and npm, from the vault"
                    },
                    {
                        "k": "host:mac-mini-old",
                        "v": null
                    }
                ],
                "w": 0
            },
            "studio-infrastructure": {
                "v": "GitHub and npm, from the vault",
                "from": "all",
                "k": "all",
                "h": "mac-mini-old",
                "chain": [
                    {
                        "k": "all",
                        "v": "GitHub and npm, from the vault"
                    },
                    {
                        "k": "host:mac-mini-old",
                        "v": null
                    },
                    {
                        "k": "studio-infrastructure",
                        "v": null
                    }
                ],
                "w": 0
            }
        },
        "usage": {
            "mac-mini": {
                "v": "Every 2 s while watched, 60 s otherwise",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "Every 2 s while watched, 60 s otherwise"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    }
                ],
                "w": 0
            },
            "development-linux": {
                "v": "Every 2 s while watched, 60 s otherwise",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "Every 2 s while watched, 60 s otherwise"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "development-linux",
                        "v": null
                    }
                ],
                "w": 0
            },
            "development-macos": {
                "v": "Every 2 s while watched, 60 s otherwise",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "Every 2 s while watched, 60 s otherwise"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "development-macos",
                        "v": null
                    }
                ],
                "w": 0
            },
            "tmp-bench4": {
                "v": "Every 2 s while watched, 60 s otherwise",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "Every 2 s while watched, 60 s otherwise"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "tmp-bench4",
                        "v": null
                    }
                ],
                "w": 0
            },
            "tmp-desktop1-build": {
                "v": "Every 2 s while watched, 60 s otherwise",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "Every 2 s while watched, 60 s otherwise"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "tmp-desktop1-build",
                        "v": null
                    }
                ],
                "w": 0
            },
            "macbook-pro": {
                "v": "Every 2 s while watched, 60 s otherwise",
                "from": "all",
                "k": "all",
                "h": "macbook-pro",
                "chain": [
                    {
                        "k": "all",
                        "v": "Every 2 s while watched, 60 s otherwise"
                    },
                    {
                        "k": "host:macbook-pro",
                        "v": null
                    }
                ],
                "w": 0
            },
            "web-server": {
                "v": "Every 2 s while watched, 60 s otherwise",
                "from": "all",
                "k": "all",
                "h": "macbook-pro",
                "chain": [
                    {
                        "k": "all",
                        "v": "Every 2 s while watched, 60 s otherwise"
                    },
                    {
                        "k": "host:macbook-pro",
                        "v": null
                    },
                    {
                        "k": "web-server",
                        "v": null
                    }
                ],
                "w": 0
            },
            "mac-mini-old": {
                "v": "Every 2 s while watched, 60 s otherwise",
                "from": "all",
                "k": "all",
                "h": "mac-mini-old",
                "chain": [
                    {
                        "k": "all",
                        "v": "Every 2 s while watched, 60 s otherwise"
                    },
                    {
                        "k": "host:mac-mini-old",
                        "v": null
                    }
                ],
                "w": 0
            },
            "studio-infrastructure": {
                "v": "Every 2 s while watched, 60 s otherwise",
                "from": "all",
                "k": "all",
                "h": "mac-mini-old",
                "chain": [
                    {
                        "k": "all",
                        "v": "Every 2 s while watched, 60 s otherwise"
                    },
                    {
                        "k": "host:mac-mini-old",
                        "v": null
                    },
                    {
                        "k": "studio-infrastructure",
                        "v": null
                    }
                ],
                "w": 0
            }
        },
        "storage": {
            "mac-mini": {
                "v": "Read every 5 min",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "Read every 5 min"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    }
                ],
                "w": 0
            },
            "development-linux": {
                "v": "Read every 5 min",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "Read every 5 min"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "development-linux",
                        "v": null
                    }
                ],
                "w": 0
            },
            "development-macos": {
                "v": "Read every 5 min",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "Read every 5 min"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "development-macos",
                        "v": null
                    }
                ],
                "w": 0
            },
            "tmp-bench4": {
                "v": "Read every 5 min",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "Read every 5 min"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "tmp-bench4",
                        "v": null
                    }
                ],
                "w": 0
            },
            "tmp-desktop1-build": {
                "v": "Read every 5 min",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "Read every 5 min"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "tmp-desktop1-build",
                        "v": null
                    }
                ],
                "w": 0
            },
            "macbook-pro": {
                "v": "Read every 5 min",
                "from": "all",
                "k": "all",
                "h": "macbook-pro",
                "chain": [
                    {
                        "k": "all",
                        "v": "Read every 5 min"
                    },
                    {
                        "k": "host:macbook-pro",
                        "v": null
                    }
                ],
                "w": 0
            },
            "web-server": {
                "v": "Read every 5 min",
                "from": "all",
                "k": "all",
                "h": "macbook-pro",
                "chain": [
                    {
                        "k": "all",
                        "v": "Read every 5 min"
                    },
                    {
                        "k": "host:macbook-pro",
                        "v": null
                    },
                    {
                        "k": "web-server",
                        "v": null
                    }
                ],
                "w": 0
            },
            "mac-mini-old": {
                "v": "Read every 5 min",
                "from": "all",
                "k": "all",
                "h": "mac-mini-old",
                "chain": [
                    {
                        "k": "all",
                        "v": "Read every 5 min"
                    },
                    {
                        "k": "host:mac-mini-old",
                        "v": null
                    }
                ],
                "w": 0
            },
            "studio-infrastructure": {
                "v": "Read every 5 min",
                "from": "all",
                "k": "all",
                "h": "mac-mini-old",
                "chain": [
                    {
                        "k": "all",
                        "v": "Read every 5 min"
                    },
                    {
                        "k": "host:mac-mini-old",
                        "v": null
                    },
                    {
                        "k": "studio-infrastructure",
                        "v": null
                    }
                ],
                "w": 0
            }
        },
        "network": {
            "mac-mini": {
                "v": "Tailnet only, no public port",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "Tailnet only, no public port"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    }
                ],
                "w": 0
            },
            "development-linux": {
                "v": "Tailnet only, no public port",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "Tailnet only, no public port"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "development-linux",
                        "v": null
                    }
                ],
                "w": 0
            },
            "development-macos": {
                "v": "Tailnet only, no public port",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "Tailnet only, no public port"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "development-macos",
                        "v": null
                    }
                ],
                "w": 0
            },
            "tmp-bench4": {
                "v": "Tailnet only, no public port",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "Tailnet only, no public port"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "tmp-bench4",
                        "v": null
                    }
                ],
                "w": 0
            },
            "tmp-desktop1-build": {
                "v": "Tailnet only, no public port",
                "from": "all",
                "k": "all",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "Tailnet only, no public port"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "tmp-desktop1-build",
                        "v": null
                    }
                ],
                "w": 0
            },
            "macbook-pro": {
                "v": "Tailnet only, no public port",
                "from": "all",
                "k": "all",
                "h": "macbook-pro",
                "chain": [
                    {
                        "k": "all",
                        "v": "Tailnet only, no public port"
                    },
                    {
                        "k": "host:macbook-pro",
                        "v": null
                    }
                ],
                "w": 0
            },
            "web-server": {
                "v": "Port 8080 shared on the tailnet",
                "from": "here",
                "k": "web-server",
                "h": "macbook-pro",
                "chain": [
                    {
                        "k": "all",
                        "v": "Tailnet only, no public port"
                    },
                    {
                        "k": "host:macbook-pro",
                        "v": null
                    },
                    {
                        "k": "web-server",
                        "v": "Port 8080 shared on the tailnet"
                    }
                ],
                "w": 2
            },
            "mac-mini-old": {
                "v": "Tailnet only, SSH from the old cluster",
                "from": "here",
                "k": "host:mac-mini-old",
                "h": "mac-mini-old",
                "chain": [
                    {
                        "k": "all",
                        "v": "Tailnet only, no public port"
                    },
                    {
                        "k": "host:mac-mini-old",
                        "v": "Tailnet only, SSH from the old cluster"
                    }
                ],
                "w": 1
            },
            "studio-infrastructure": {
                "v": "Tailnet only, SSH from the old cluster",
                "from": "host",
                "k": "host:mac-mini-old",
                "h": "mac-mini-old",
                "chain": [
                    {
                        "k": "all",
                        "v": "Tailnet only, no public port"
                    },
                    {
                        "k": "host:mac-mini-old",
                        "v": "Tailnet only, SSH from the old cluster"
                    },
                    {
                        "k": "studio-infrastructure",
                        "v": null
                    }
                ],
                "w": 1
            }
        },
        "awake": {
            "mac-mini": {
                "v": "Until 18:00, then while machines run",
                "from": "here",
                "k": "host:mac-mini",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "While machines run"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": "Until 18:00, then while machines run"
                    }
                ],
                "w": 1
            },
            "development-linux": null,
            "development-macos": null,
            "tmp-bench4": null,
            "tmp-desktop1-build": null,
            "macbook-pro": {
                "v": "While it is plugged in",
                "from": "here",
                "k": "host:macbook-pro",
                "h": "macbook-pro",
                "chain": [
                    {
                        "k": "all",
                        "v": "While machines run"
                    },
                    {
                        "k": "host:macbook-pro",
                        "v": "While it is plugged in"
                    }
                ],
                "w": 1
            },
            "web-server": null,
            "mac-mini-old": {
                "v": "While machines run",
                "from": "all",
                "k": "all",
                "h": "mac-mini-old",
                "chain": [
                    {
                        "k": "all",
                        "v": "While machines run"
                    },
                    {
                        "k": "host:mac-mini-old",
                        "v": null
                    }
                ],
                "w": 0
            },
            "studio-infrastructure": null
        },
        "virtual": {
            "mac-mini": {
                "v": "Keep 9 GB for macOS",
                "from": "here",
                "k": "host:mac-mini",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": "Keep 8 GB for macOS"
                    },
                    {
                        "k": "host:mac-mini",
                        "v": "Keep 9 GB for macOS"
                    }
                ],
                "w": 1
            },
            "development-linux": null,
            "development-macos": null,
            "tmp-bench4": null,
            "tmp-desktop1-build": null,
            "macbook-pro": {
                "v": "Keep 11 GB for macOS",
                "from": "here",
                "k": "host:macbook-pro",
                "h": "macbook-pro",
                "chain": [
                    {
                        "k": "all",
                        "v": "Keep 8 GB for macOS"
                    },
                    {
                        "k": "host:macbook-pro",
                        "v": "Keep 11 GB for macOS"
                    }
                ],
                "w": 1
            },
            "web-server": null,
            "mac-mini-old": {
                "v": "Keep 6 GB for macOS",
                "from": "here",
                "k": "host:mac-mini-old",
                "h": "mac-mini-old",
                "chain": [
                    {
                        "k": "all",
                        "v": "Keep 8 GB for macOS"
                    },
                    {
                        "k": "host:mac-mini-old",
                        "v": "Keep 6 GB for macOS"
                    }
                ],
                "w": 1
            },
            "studio-infrastructure": null
        },
        "backups": {
            "mac-mini": {
                "v": "Time Machine, every hour",
                "from": "here",
                "k": "mac-mini",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": null
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "mac-mini",
                        "v": "Time Machine, every hour"
                    }
                ],
                "w": 2
            },
            "development-linux": {
                "v": "Every night at 03:00, 7 kept",
                "from": "here",
                "k": "development-linux",
                "h": "mac-mini",
                "chain": [
                    {
                        "k": "all",
                        "v": null
                    },
                    {
                        "k": "host:mac-mini",
                        "v": null
                    },
                    {
                        "k": "development-linux",
                        "v": "Every night at 03:00, 7 kept"
                    }
                ],
                "w": 2
            },
            "development-macos": null,
            "tmp-bench4": null,
            "tmp-desktop1-build": null,
            "macbook-pro": null,
            "web-server": {
                "v": "Every hour, 24 kept",
                "from": "here",
                "k": "web-server",
                "h": "macbook-pro",
                "chain": [
                    {
                        "k": "all",
                        "v": null
                    },
                    {
                        "k": "host:macbook-pro",
                        "v": null
                    },
                    {
                        "k": "web-server",
                        "v": "Every hour, 24 kept"
                    }
                ],
                "w": 2
            },
            "mac-mini-old": null,
            "studio-infrastructure": null
        },
        "servers": {
            "mac-mini": null,
            "development-linux": null,
            "development-macos": null,
            "tmp-bench4": null,
            "tmp-desktop1-build": null,
            "macbook-pro": null,
            "web-server": {
                "v": "Checked every 30 s",
                "from": "here",
                "k": "web-server",
                "h": "macbook-pro",
                "chain": [
                    {
                        "k": "all",
                        "v": null
                    },
                    {
                        "k": "host:macbook-pro",
                        "v": null
                    },
                    {
                        "k": "web-server",
                        "v": "Checked every 30 s"
                    }
                ],
                "w": 2
            },
            "mac-mini-old": null,
            "studio-infrastructure": {
                "v": "Checked every 30 s",
                "from": "here",
                "k": "studio-infrastructure",
                "h": "mac-mini-old",
                "chain": [
                    {
                        "k": "all",
                        "v": null
                    },
                    {
                        "k": "host:mac-mini-old",
                        "v": null
                    },
                    {
                        "k": "studio-infrastructure",
                        "v": "Checked every 30 s"
                    }
                ],
                "w": 2
            }
        }
    },
    "setWhere": {
        "passwords": "All machines",
        "accounts": "All machines; development-linux, tmp-bench4, tmp-desktop1-build change it",
        "usage": "All machines",
        "storage": "All machines",
        "network": "All machines, Mac mini (old) and its machines; web-server changes it",
        "awake": "All machines, Mac mini, MacBook Pro",
        "virtual": "All machines, Mac mini, MacBook Pro, Mac mini (old)",
        "backups": "Only on Mac mini, development-linux, web-server",
        "servers": "Only on web-server, studio-infrastructure"
    },
    "drift": {
        "mac-mini": [],
        "development-linux": [],
        "development-macos": [
            {
                "name": "Node",
                "have": "24.10",
                "want": "24.11.1",
                "kind": "Update"
            },
            {
                "name": "xcodes",
                "have": "missing",
                "want": "1.6",
                "kind": "Install"
            }
        ],
        "tmp-bench4": [],
        "tmp-desktop1-build": [],
        "macbook-pro": [],
        "web-server": [],
        "mac-mini-old": [],
        "studio-infrastructure": []
    },
    "extras": {
        "mac-mini": [],
        "development-linux": [],
        "development-macos": [
            {
                "name": "ripgrep",
                "have": "14.1"
            }
        ],
        "tmp-bench4": [],
        "tmp-desktop1-build": [],
        "macbook-pro": [],
        "web-server": [],
        "mac-mini-old": [],
        "studio-infrastructure": []
    },
    "st": {
        "mac-mini": {
            "k": "running",
            "label": "Online",
            "tone": "ok"
        },
        "development-linux": {
            "k": "running",
            "label": "Running",
            "tone": "ok"
        },
        "development-macos": {
            "k": "running",
            "label": "Running",
            "tone": "ok"
        },
        "tmp-bench4": {
            "k": "stopped",
            "label": "Stopped",
            "tone": "off"
        },
        "tmp-desktop1-build": {
            "k": "silent",
            "label": "Not answering",
            "tone": "warn"
        },
        "macbook-pro": {
            "k": "running",
            "label": "Online",
            "tone": "ok"
        },
        "web-server": {
            "k": "running",
            "label": "Running",
            "tone": "ok"
        },
        "mac-mini-old": {
            "k": "away",
            "label": "Unreachable · last seen Dec 10",
            "tone": "off"
        },
        "studio-infrastructure": {
            "k": "away",
            "label": "Unreachable · last seen Dec 10",
            "tone": "off",
            "sub": "its device is unreachable"
        }
    },
    "tone": {
        "mac-mini": "warn",
        "development-linux": "warn",
        "development-macos": "warn",
        "tmp-bench4": "off",
        "tmp-desktop1-build": "warn",
        "macbook-pro": "warn",
        "web-server": "ok",
        "mac-mini-old": "off",
        "studio-infrastructure": "off"
    },
    "free": {
        "mac-mini": 19,
        "macbook-pro": 21,
        "mac-mini-old": 2
    },
    "disk": {
        "mac-mini": 140,
        "development-linux": 49,
        "development-macos": 37,
        "tmp-bench4": 16,
        "tmp-desktop1-build": 33,
        "macbook-pro": 325,
        "web-server": 12,
        "mac-mini-old": null,
        "studio-infrastructure": 25
    },
    "cpu1h": {
        "a": [
            25.183666657749562,
            25.272727842493914,
            23.870094506716356,
            22.425364062148333,
            22.965317307425813,
            20.54578058566556,
            23.33807630463975,
            20.272479985557545,
            25.805273161182964,
            25.967579095066036,
            22.881881424710507,
            19.046180298660232,
            19.84488297767755,
            20.918284366898643,
            24.2434915812002,
            23.81679854271583,
            32.952857958666975,
            30.71796986899953,
            30.505123303596186,
            25.984687229738217,
            24.267966862118705,
            21.739882500462528,
            20.451427931779858,
            19.959433275576757,
            18.606012683649794,
            27.575786173993173,
            28.535946726480432,
            26.099247277715563,
            26.09571390503652,
            26.734407469658983,
            26.362618560553237,
            26.342133609833894,
            29.00274680146929,
            31.02523572838012,
            29.019135804699427,
            30.03715041628884,
            25.106150782921976,
            27.942273741675482,
            24.426346677891118,
            40.77385312885523,
            38.20855546560427,
            38.12604006103657,
            32.72154473171344,
            32.76939757900505,
            30.956134941745226,
            25.86389569188163,
            21.39486255569605,
            24.542200091528617,
            21.824673909275536,
            20.709720002944188,
            23.18182282477381,
            25.24309502452516,
            27.98821937549503,
            24.562787036043538,
            22.809154939170885,
            24.519968549164165,
            25.131194354683842,
            21.72270282889473,
            23.63480943247295,
            20.639676959051496
        ],
        "max": 100
    },
    "cpu24": {
        "a": [
            6.782835227879696,
            7.155537562239916,
            6.916316541446373,
            7.75429709421862,
            7.737059227402658,
            8.227299493441254,
            7.54859839733272,
            6.931002800573045,
            6.722048146709918,
            6.794147988223751,
            5.790479049874508,
            6.176631192119636,
            5.339537185427235,
            4.967269385128443,
            4.769696505330259,
            4.84661558994352,
            5.277594354323329,
            5.62496542113329,
            5.397593162329559,
            6.181333194616004,
            5.596012103684235,
            5.947967563843159,
            5.889413046347938,
            6.382890565707372,
            5.322424712993223,
            4.73321224117709,
            4.049413181633216,
            4.021053401214251,
            3.8879474250245423,
            4.833936638929475,
            4.372519024813223,
            5.133984855159299,
            4.595276653732823,
            4.651239798656626,
            5.426657674756615,
            5.688458514291247,
            4.937032466062094,
            6.063588345148959,
            5.609141255812075,
            6.016230174197299,
            5.787572844188807,
            5.791338512023655,
            5.253094103761372,
            4.959624601335362,
            5.044651278117191,
            5.578991641940164,
            6.449562843407569,
            6.339126235629856,
            6.552976220822115,
            5.571346146500979,
            5.129067208998339,
            6.294323434333105,
            5.694722566363791,
            6.386788139855614,
            6.783073872264575,
            5.857695067413791,
            5.209938874534843,
            5.497995370679758,
            5.79946761303655,
            4.978007320003242
        ],
        "max": 100
    },
    "mem": {
        "a": [
            35.57628040059353,
            38.91764542741002,
            32.721417995126686,
            36.09954821040784,
            30.27309040921661,
            26.03617868003768,
            31.06769526249483,
            29.189961931477892,
            26.416801207529158,
            23.259286145025825,
            29.621333074454093,
            31.704777912728666,
            32.50009320748858,
            33.22908044827454,
            36.046048321195116,
            32.93501559511758,
            32.094059352198144,
            31.84273159416257,
            34.85376751942382,
            39.46450481934586,
            48.16231844422055,
            41.63824928682225,
            37.34685877667566,
            36.38342330793897,
            44.06942846759283,
            36.34275340488019,
            35.32877704927638,
            30.83847266419417,
            37.23773873278246,
            37.948652939983766,
            31.96672948859926,
            32.01004074538711,
            36.966104117932744,
            31.50271416661368,
            29.384491639548987,
            31.62838529395141,
            33.21877385639747,
            32.087615237334404,
            37.94623025370786,
            38.040088875872044,
            35.667770199446956,
            41.97739563536469,
            38.1621512958758,
            32.2990940667357,
            40.95270358166214,
            34.220948217644306,
            36.095967731523196,
            39.486905694512124,
            36.02986585975336,
            34.22637687880804,
            35.83057384179925,
            42.19423454105335,
            47.112625122329256,
            55.24748890214593,
            47.0439742035516,
            49.60772630170626,
            52.43918329409159,
            48.30947665225443,
            47.50680455503093,
            50.119031837526094
        ],
        "max": 64
    },
    "rules": [
        {
            "s": "A machine that differs from its Machinefile raises a need.",
            "k": "Reports",
            "on": 1,
            "last": {
                "t": -37740000,
                "n": 9
            }
        },
        {
            "s": "Security updates are installed every night.",
            "k": "Takes action",
            "on": 1,
            "last": {
                "t": -38880000,
                "n": 6,
                "retried": 1
            }
        },
        {
            "s": "A build bench older than a day is deleted.",
            "k": "Takes action",
            "on": 1,
            "last": {
                "t": -37440000,
                "n": 2
            }
        },
        {
            "s": "A device under 15 % of free disk blocks a spawn.",
            "k": "Blocks",
            "on": 1,
            "last": {
                "t": -2880000,
                "n": 1
            }
        },
        {
            "s": "A build bench never receives an account from the vault.",
            "k": "Blocks",
            "on": 1,
            "last": null
        },
        {
            "s": "Unused system images are freed every Sunday.",
            "k": "Takes action",
            "on": 0,
            "last": null
        }
    ],
    "hist": [
        {
            "t": -360000,
            "who": "You",
            "what": "Opened a terminal",
            "where": "development-linux",
            "d": 900
        },
        {
            "t": -2880000,
            "who": "You",
            "what": "Spawned a machine",
            "where": "tmp-bench4",
            "d": 52000,
            "rule": 3
        },
        {
            "t": -7920000,
            "who": "The release gate",
            "what": "Stopped",
            "where": "tmp-bench4",
            "d": 4100
        },
        {
            "t": -37200000,
            "who": "Nightly upkeep",
            "what": "Deleted a bench older than a day",
            "where": "tmp-bench3",
            "d": 3200,
            "night": 1,
            "rule": 2
        },
        {
            "t": -37440000,
            "who": "Nightly upkeep",
            "what": "Deleted a bench older than a day",
            "where": "tmp-bench2",
            "d": 2900,
            "night": 1,
            "rule": 2
        },
        {
            "t": -37740000,
            "who": "Nightly upkeep",
            "what": "Checked every Machinefile",
            "where": "9 machines",
            "d": 41000,
            "night": 1,
            "rule": 0
        },
        {
            "t": -38280000,
            "who": "Nightly upkeep",
            "what": "Backed up",
            "where": "development-linux",
            "d": 184000,
            "night": 1
        },
        {
            "t": -38880000,
            "who": "Nightly upkeep",
            "what": "Installed security updates; one failed, then passed on retry",
            "where": "web-server",
            "d": 61000,
            "night": 1,
            "rule": 1,
            "res": "retried"
        },
        {
            "t": -50400000,
            "who": "You",
            "what": "Applied its Machinefile",
            "where": "web-server",
            "d": 22000
        },
        {
            "t": -57600000,
            "who": "An agent",
            "what": "Restarted",
            "where": "development-linux",
            "d": 14000
        }
    ],
    "M": {
        "mac-mini": {
            "kind": "host",
            "name": "Mac mini",
            "model": "M4 Pro",
            "local": 1,
            "sys": "macos",
            "cpus": 14,
            "mem": 64,
            "sysmem": 9,
            "disk": 1000,
            "reach": "ok",
            "ver": "1.0.0-beta.5",
            "mf": "host",
            "user": "you",
            "up": "12 d",
            "purpose": "Runs your machines at home, day and night",
            "addr": "mac-mini.tailnet",
            "cpu": 17
        },
        "macbook-pro": {
            "kind": "host",
            "name": "MacBook Pro",
            "model": "M3 Max",
            "sys": "macos",
            "cpus": 16,
            "mem": 36,
            "sysmem": 11,
            "disk": 1000,
            "reach": "ok",
            "ver": "1.0.0-beta.5",
            "mf": "host",
            "user": "you",
            "up": "4 d",
            "purpose": "Your laptop; it runs a machine while it is open",
            "addr": "macbook-pro.tailnet",
            "cpu": 17
        },
        "mac-mini-old": {
            "kind": "host",
            "name": "Mac mini (old)",
            "model": "M2",
            "sys": "macos",
            "cpus": 8,
            "mem": 16,
            "sysmem": 6,
            "disk": 500,
            "reach": "away",
            "ver": "1.0.0-beta.3",
            "mf": "host",
            "user": "the old cluster",
            "up": null,
            "purpose": "The old cluster, kept until it is moved",
            "addr": "mac-mini-old.tailnet",
            "cpu": 0
        },
        "development-linux": {
            "kind": "vm",
            "host": "mac-mini",
            "sys": "linux",
            "life": "kept",
            "vm": "running",
            "agent": "ok",
            "mem": 16,
            "cpus": 8,
            "disk": 120,
            "color": "--k1",
            "cpu": 22,
            "up": "3 d",
            "purpose": "Daily development: builds, gates and renders",
            "mf": "webdev",
            "user": "you and 3 agents",
            "addr": "development-linux.spwn",
            "ip": "192.168.64.39"
        },
        "development-macos": {
            "kind": "vm",
            "host": "mac-mini",
            "sys": "macos",
            "life": "kept",
            "vm": "running",
            "agent": "ok",
            "mem": 12,
            "cpus": 6,
            "disk": 90,
            "color": "--k2",
            "cpu": 9,
            "up": "7 h",
            "purpose": "macOS builds and the Swift menu bar tests",
            "mf": "macdev",
            "user": "you",
            "addr": "development-macos.spwn",
            "ip": "192.168.64.41"
        },
        "tmp-bench4": {
            "kind": "vm",
            "host": "mac-mini",
            "sys": "linux",
            "life": "temporary",
            "vm": "stopped",
            "agent": "ok",
            "mem": 8,
            "cpus": 4,
            "disk": 40,
            "color": "--k3",
            "cpu": 31,
            "up": null,
            "purpose": "Release bench for the Linux gate",
            "mf": "bench",
            "user": "the release gate",
            "addr": "tmp-bench4.spwn",
            "ip": "192.168.64.44"
        },
        "tmp-desktop1-build": {
            "kind": "vm",
            "host": "mac-mini",
            "sys": "macos",
            "life": "temporary",
            "vm": "running",
            "agent": "silent",
            "mem": 8,
            "cpus": 4,
            "disk": 80,
            "color": "--k4",
            "cpu": 4,
            "up": "2 d",
            "purpose": "Release machine for the desktop build",
            "mf": "bench",
            "user": "the release gate",
            "addr": "tmp-desktop1-build.spwn",
            "ip": "192.168.64.47"
        },
        "web-server": {
            "kind": "vm",
            "host": "macbook-pro",
            "sys": "linux",
            "life": "always on",
            "vm": "running",
            "agent": "ok",
            "mem": 4,
            "cpus": 2,
            "disk": 30,
            "color": "--k3",
            "cpu": 6,
            "up": "21 d",
            "purpose": "Serves the preview site on the tailnet",
            "mf": "webserver",
            "user": "your devices",
            "addr": "web-server.spwn",
            "ip": "192.168.64.12"
        },
        "studio-infrastructure": {
            "kind": "vm",
            "host": "mac-mini-old",
            "sys": "linux",
            "life": "always on",
            "vm": "running",
            "agent": "ok",
            "mem": 8,
            "cpus": 4,
            "disk": 60,
            "color": "--rest",
            "cpu": 12,
            "up": null,
            "purpose": "The k3s cluster",
            "mf": "webserver",
            "user": "the old cluster",
            "addr": "studio-infrastructure.spwn",
            "ip": "10.0.0.8"
        }
    },
    "MF": [
        {
            "id": "webdev",
            "n": "Software developer's computer",
            "ic": "code",
            "sys": "linux",
            "mem": 16,
            "disk": 120,
            "ship": 1,
            "launch": 1,
            "tags": [
                "Dev",
                "github",
                "docker",
                "linux"
            ],
            "d": "Clones, builds, tests and opens pull requests.",
            "progs": [
                [
                    "git",
                    "2.47"
                ],
                [
                    "GitHub CLI",
                    "latest"
                ],
                [
                    "Node",
                    "latest 24"
                ],
                [
                    "Bun",
                    "1.3"
                ],
                [
                    "uv",
                    "0.5"
                ],
                [
                    "Docker",
                    "27"
                ],
                [
                    "Claude Code",
                    "latest"
                ]
            ],
            "acc": [
                [
                    "github",
                    "GitHub"
                ],
                [
                    "npm",
                    "npm"
                ],
                [
                    "model",
                    "Model provider"
                ]
            ],
            "dirs": [
                "~/work",
                "~/scratch",
                "~/.cache/agent"
            ],
            "work": [
                [
                    "docker",
                    "Docker",
                    "Answers",
                    "docker info"
                ],
                [
                    "egress",
                    "Outbound network",
                    "Listed hosts only",
                    "spwn egress --check"
                ]
            ],
            "guard": [
                "A deploy key for one repository",
                "It can only open pull requests",
                "A warm dependency cache"
            ],
            "file": "@spwn/software-developer.yaml"
        },
        {
            "id": "support",
            "n": "Customer support computer",
            "ic": "headset",
            "sys": "linux",
            "mem": 4,
            "disk": 20,
            "ship": 1,
            "launch": 1,
            "tags": [
                "Support",
                "helpdesk",
                "browser-profile",
                "web-apps"
            ],
            "d": "The help desk, inbox and knowledge base, signed in.",
            "progs": [
                [
                    "Chromium",
                    "latest"
                ]
            ],
            "acc": [
                [
                    "helpdesk",
                    "Help desk"
                ],
                [
                    "kb",
                    "Knowledge base"
                ],
                [
                    "orders",
                    "Orders, read only"
                ],
                [
                    "chat",
                    "Team chat"
                ]
            ],
            "dirs": [
                "~/macros",
                "~/policies",
                "~/transcripts"
            ],
            "work": [
                [
                    "policies",
                    "Refund policies",
                    "Under 7 days old",
                    "find ~/policies -mtime -7"
                ],
                [
                    "tz",
                    "Time zone",
                    "The support region",
                    "timedatectl"
                ]
            ],
            "guard": [
                "Order data is read only",
                "Sensitive replies stay drafts for a person"
            ],
            "lic": "A help-desk seat",
            "file": "@spwn/customer-support.yaml"
        },
        {
            "id": "analyst",
            "n": "Data analyst's computer",
            "ic": "chart",
            "sys": "linux",
            "mem": 16,
            "disk": 80,
            "ship": 1,
            "launch": 1,
            "tags": [
                "Research",
                "data",
                "python",
                "notebooks"
            ],
            "d": "Notebooks and a dashboard tool, the warehouse read only.",
            "progs": [
                [
                    "uv",
                    "0.5"
                ],
                [
                    "Jupyter",
                    "4"
                ],
                [
                    "DuckDB",
                    "1.1"
                ],
                [
                    "dbt",
                    "1.9"
                ],
                [
                    "Metabase",
                    "0.52"
                ]
            ],
            "acc": [
                [
                    "warehouse",
                    "Warehouse, read only"
                ],
                [
                    "bi",
                    "Dashboard tool"
                ],
                [
                    "github",
                    "GitHub"
                ]
            ],
            "dirs": [
                "~/data/raw",
                "~/data/work",
                "~/reports",
                "~/notebooks"
            ],
            "work": [
                [
                    "wh",
                    "Warehouse",
                    "Answers select 1",
                    "duckdb -c \"select 1\""
                ],
                [
                    "raw",
                    "Raw data folder",
                    "Read only",
                    "stat ~/data/raw"
                ]
            ],
            "guard": [
                "A read-only database role",
                "A memory limit per notebook"
            ],
            "file": "@spwn/data-analyst.yaml"
        },
        {
            "id": "books",
            "n": "Bookkeeper's computer",
            "ic": "calc",
            "sys": "linux",
            "mem": 4,
            "disk": 40,
            "ship": 1,
            "launch": 1,
            "tags": [
                "Finance",
                "accounting",
                "encrypted",
                "web-apps"
            ],
            "d": "Books, bank feeds and receipts, reconciled daily.",
            "progs": [
                [
                    "Chromium",
                    "latest"
                ],
                [
                    "LibreOffice",
                    "24"
                ],
                [
                    "OCR tools",
                    "latest"
                ]
            ],
            "acc": [
                [
                    "ledger",
                    "Accounting"
                ],
                [
                    "bank",
                    "Bank, read only"
                ],
                [
                    "receipts",
                    "Receipts inbox"
                ]
            ],
            "dirs": [
                "~/clients",
                "~/exports"
            ],
            "work": [
                [
                    "feed",
                    "Bank feed",
                    "Refreshed within 24 h",
                    "spwn check bank-feed"
                ],
                [
                    "backup",
                    "Last export",
                    "Backed up within 24 h",
                    "spwn check backup ~/exports"
                ]
            ],
            "guard": [
                "Payments and filings wait for a person",
                "Bank files land in one locked folder"
            ],
            "lic": "An accounting subscription",
            "file": "@spwn/bookkeeper.yaml"
        },
        {
            "id": "video",
            "n": "Video editor's computer",
            "ic": "film",
            "sys": "macos",
            "mem": 16,
            "disk": 200,
            "ship": 1,
            "launch": 1,
            "tags": [
                "Video",
                "macos",
                "resolve",
                "ffmpeg"
            ],
            "d": "Footage in, a finished cut out.",
            "progs": [
                [
                    "DaVinci Resolve",
                    "21.1"
                ],
                [
                    "ffmpeg",
                    "7"
                ],
                [
                    "HandBrake",
                    "1.9"
                ]
            ],
            "acc": [
                [
                    "stock",
                    "Stock footage"
                ],
                [
                    "youtube",
                    "YouTube Studio"
                ],
                [
                    "drive",
                    "Delivery drive"
                ]
            ],
            "dirs": [
                "~/Footage/raw",
                "~/Footage/proxies",
                "~/Projects",
                "~/Exports"
            ],
            "work": [
                [
                    "scratch",
                    "Free disk",
                    "Over 100 GB",
                    "df -h ~"
                ],
                [
                    "raw",
                    "Raw footage folder",
                    "Read only",
                    "stat ~/Footage/raw"
                ]
            ],
            "guard": [
                "Raw footage is read only",
                "Edits by timeline files when Studio is absent"
            ],
            "lic": "DaVinci Resolve Studio, for its agent link",
            "file": "@spwn/video-editor.yaml"
        },
        {
            "id": "sdr",
            "n": "Sales prospecting computer",
            "ic": "telescope",
            "sys": "linux",
            "mem": 4,
            "disk": 20,
            "ship": 1,
            "tags": [
                "Sales",
                "crm",
                "outreach",
                "web-apps"
            ],
            "d": "Finds leads, writes first emails, logs the CRM.",
            "progs": [
                [
                    "Chromium",
                    "latest"
                ]
            ],
            "acc": [
                [
                    "crm",
                    "CRM"
                ],
                [
                    "mail",
                    "Mailbox"
                ],
                [
                    "cal",
                    "Calendar"
                ]
            ],
            "dirs": [
                "~/lists",
                "~/sequences",
                "~/call-notes"
            ],
            "work": [
                [
                    "dkim",
                    "Sending domain",
                    "SPF and DKIM set",
                    "dig txt"
                ],
                [
                    "cap",
                    "Daily sends",
                    "Under the cap",
                    "spwn check send-cap"
                ]
            ],
            "guard": [
                "A daily send limit",
                "A person approves each new template"
            ],
            "lic": "Sales Navigator and enrichment",
            "file": "@spwn/sales-prospecting.yaml"
        },
        {
            "id": "research",
            "n": "Researcher's computer",
            "ic": "search",
            "sys": "linux",
            "mem": 8,
            "disk": 40,
            "ship": 1,
            "tags": [
                "Research",
                "web-apps",
                "pdf",
                "notes"
            ],
            "d": "Reads the web, writes a sourced brief.",
            "progs": [
                [
                    "Chromium",
                    "latest"
                ],
                [
                    "Zotero",
                    "7"
                ],
                [
                    "pandoc",
                    "3.5"
                ],
                [
                    "Obsidian",
                    "latest"
                ]
            ],
            "acc": [
                [
                    "news",
                    "News subscriptions"
                ],
                [
                    "notes",
                    "Cloud notes"
                ]
            ],
            "dirs": [
                "~/sources",
                "~/notes",
                "~/briefs"
            ],
            "work": [
                [
                    "src",
                    "Every brief",
                    "Has its sources",
                    "spwn check sources ~/briefs"
                ]
            ],
            "guard": [
                "Every visited address is logged"
            ],
            "lic": "News and database subscriptions",
            "file": "@spwn/researcher.yaml"
        },
        {
            "id": "design",
            "n": "Graphic designer's computer",
            "ic": "pen",
            "sys": "macos",
            "mem": 16,
            "disk": 100,
            "ship": 1,
            "tags": [
                "Design",
                "macos",
                "figma",
                "brand"
            ],
            "d": "Design apps, brand folder and fonts, ready.",
            "progs": [
                [
                    "Figma",
                    "latest"
                ],
                [
                    "Inkscape",
                    "1.4"
                ],
                [
                    "ImageMagick",
                    "7"
                ]
            ],
            "acc": [
                [
                    "figma",
                    "Figma"
                ],
                [
                    "adobe",
                    "Adobe or Affinity"
                ],
                [
                    "brand",
                    "Brand drive"
                ]
            ],
            "dirs": [
                "~/Brand",
                "~/Work",
                "~/Exports"
            ],
            "work": [
                [
                    "fonts",
                    "Brand fonts",
                    "Installed",
                    "fc-list"
                ],
                [
                    "brand",
                    "Brand folder",
                    "Matches its hash list",
                    "spwn check hashes ~/Brand"
                ]
            ],
            "guard": [
                "The brand folder is read only",
                "Exports is the only output"
            ],
            "lic": "Adobe or Affinity",
            "file": "@spwn/graphic-designer.yaml"
        },
        {
            "id": "legal",
            "n": "Paralegal's computer",
            "ic": "scale",
            "sys": "macos",
            "mem": 8,
            "disk": 60,
            "ship": 1,
            "tags": [
                "Ops",
                "legal",
                "encrypted",
                "macos"
            ],
            "d": "A locked-down desk for contracts and redlines.",
            "progs": [
                [
                    "Microsoft Word",
                    "16"
                ],
                [
                    "PDF tools",
                    "latest"
                ]
            ],
            "acc": [
                [
                    "practice",
                    "Practice management"
                ],
                [
                    "filing",
                    "Court e-filing"
                ],
                [
                    "mail",
                    "Mailbox"
                ]
            ],
            "dirs": [
                "~/Matters",
                "~/Templates",
                "~/Redlines"
            ],
            "work": [
                [
                    "sync",
                    "Matter folders",
                    "Never synced outside",
                    "spwn check sync ~/Matters"
                ]
            ],
            "guard": [
                "Every file read is logged",
                "A person reviews before any filing"
            ],
            "lic": "Microsoft 365 and practice management",
            "file": "@spwn/paralegal.yaml"
        },
        {
            "id": "recruit",
            "n": "Recruiter's computer",
            "ic": "usersearch",
            "sys": "linux",
            "mem": 4,
            "disk": 20,
            "ship": 1,
            "tags": [
                "Ops",
                "hiring",
                "crm",
                "web-apps"
            ],
            "d": "Sourcing, outreach and the applicant tracker.",
            "progs": [
                [
                    "Chromium",
                    "latest"
                ]
            ],
            "acc": [
                [
                    "ats",
                    "Applicant tracker"
                ],
                [
                    "li",
                    "LinkedIn"
                ],
                [
                    "mail",
                    "Mailbox"
                ]
            ],
            "dirs": [
                "~/roles",
                "~/resumes"
            ],
            "work": [
                [
                    "crit",
                    "Each role",
                    "Has its criteria",
                    "spwn check criteria ~/roles"
                ]
            ],
            "guard": [
                "It ranks and drafts, never rejects"
            ],
            "lic": "LinkedIn Recruiter and an applicant tracker",
            "file": "@spwn/recruiter.yaml"
        },
        {
            "id": "qa",
            "n": "QA tester's computer",
            "ic": "bug",
            "sys": "linux",
            "mem": 8,
            "disk": 60,
            "ship": 1,
            "tags": [
                "Dev",
                "testing",
                "playwright",
                "browsers"
            ],
            "d": "Browsers, a recorder and a ticket per defect.",
            "progs": [
                [
                    "Playwright",
                    "1.57"
                ],
                [
                    "Chromium",
                    "latest"
                ],
                [
                    "Firefox",
                    "latest"
                ]
            ],
            "acc": [
                [
                    "tracker",
                    "Bug tracker"
                ],
                [
                    "staging",
                    "Staging app"
                ]
            ],
            "dirs": [
                "~/specs",
                "~/runs",
                "~/recordings"
            ],
            "work": [
                [
                    "stg",
                    "Staging",
                    "Reachable",
                    "curl -fsS $STAGING"
                ],
                [
                    "pii",
                    "Test data",
                    "No real personal data",
                    "spwn check pii ~/runs"
                ]
            ],
            "guard": [
                "Staging credentials only, never production",
                "Recording on by default"
            ],
            "file": "@spwn/qa-tester.yaml"
        },
        {
            "id": "itadmin",
            "n": "IT admin's computer",
            "ic": "servercog",
            "sys": "linux",
            "mem": 4,
            "disk": 30,
            "ship": 1,
            "tags": [
                "Ops",
                "infra",
                "ssh",
                "audit"
            ],
            "d": "A jump box with consoles, runbooks and an audit log.",
            "progs": [
                [
                    "Ansible",
                    "11"
                ],
                [
                    "Terraform",
                    "1.10"
                ],
                [
                    "kubectl",
                    "1.32"
                ]
            ],
            "acc": [
                [
                    "idp",
                    "Identity provider"
                ],
                [
                    "cloud",
                    "Cloud, read only"
                ],
                [
                    "mdm",
                    "Device management"
                ]
            ],
            "dirs": [
                "~/runbooks",
                "~/inventory",
                "~/audit"
            ],
            "work": [
                [
                    "keys",
                    "SSH keys",
                    "In the vault, not on disk",
                    "spwn check keys"
                ],
                [
                    "audit",
                    "Every command",
                    "Appends to the audit log",
                    "spwn check audit"
                ]
            ],
            "guard": [
                "Read-only roles by default",
                "Every write waits for a person"
            ],
            "file": "@spwn/it-admin.yaml"
        },
        {
            "id": "macdev",
            "n": "macOS app developer's computer",
            "ic": "term",
            "sys": "macos",
            "mem": 12,
            "disk": 90,
            "tags": [
                "Dev",
                "macos",
                "xcode"
            ],
            "d": "Xcode tools, Node and the Swift test bench.",
            "progs": [
                [
                    "Node",
                    "latest 24"
                ],
                [
                    "xcodes",
                    "1.6"
                ],
                [
                    "GitHub CLI",
                    "latest"
                ],
                [
                    "Claude Code",
                    "latest"
                ]
            ],
            "acc": [
                [
                    "github",
                    "GitHub"
                ]
            ],
            "dirs": [
                "~/work"
            ],
            "guard": [
                "It can only open pull requests"
            ],
            "file": "development-macos.yaml"
        },
        {
            "id": "bench",
            "n": "Build bench",
            "ic": "wrench",
            "sys": "linux",
            "mem": 8,
            "disk": 40,
            "life": "temporary",
            "tags": [
                "Dev",
                "ci",
                "temporary"
            ],
            "d": "A clean machine the release gate builds on, then throws away.",
            "progs": [
                [
                    "Node",
                    "latest 24"
                ],
                [
                    "Bun",
                    "1.3"
                ],
                [
                    "Docker",
                    "27"
                ]
            ],
            "acc": [],
            "dirs": [
                "~/build"
            ],
            "guard": [
                "No account signed in",
                "Deleted after the gate"
            ],
            "file": "bench.yaml"
        },
        {
            "id": "webserver",
            "n": "Small web server",
            "ic": "server",
            "sys": "linux",
            "mem": 4,
            "disk": 30,
            "life": "always on",
            "tags": [
                "Ops",
                "caddy",
                "always-on"
            ],
            "d": "Serves a site to your own devices, and restarts itself.",
            "progs": [
                [
                    "Caddy",
                    "2.8"
                ]
            ],
            "acc": [],
            "dirs": [
                "~/site"
            ],
            "guard": [
                "One port, on your tailnet only"
            ],
            "file": "web-server.yaml"
        },
        {
            "id": "host",
            "n": "Spwn device",
            "ic": "host",
            "sys": "macos",
            "mem": 0,
            "disk": 0,
            "tags": [
                "spwn"
            ],
            "d": "A computer of yours that runs machines: secured, awake when needed, its virtualization set.",
            "progs": [
                [
                    "Spwn engine",
                    "1.0"
                ],
                [
                    "Tailscale",
                    "1.80"
                ]
            ],
            "acc": [],
            "dirs": [],
            "guard": [
                "Room kept for macOS itself"
            ],
            "file": "@spwn/device-macos.yaml"
        }
    ],
    "EXT": [
        {
            "id": "passwords",
            "name": "Passwords",
            "ic": "lock",
            "all": "One vault, 14 items"
        },
        {
            "id": "accounts",
            "name": "Accounts",
            "ic": "key",
            "all": "GitHub and npm, from the vault",
            "here": {
                "development-linux": "Its own GitHub sign-in",
                "tmp-bench4": "None: a bench signs in to nothing",
                "tmp-desktop1-build": "None: a bench signs in to nothing"
            }
        },
        {
            "id": "usage",
            "name": "Usage",
            "ic": "pulse",
            "all": "Every 2 s while watched, 60 s otherwise",
            "tab": "usage"
        },
        {
            "id": "storage",
            "name": "Storage",
            "ic": "disk",
            "all": "Read every 5 min",
            "tab": "storage"
        },
        {
            "id": "network",
            "name": "Network",
            "ic": "net",
            "all": "Tailnet only, no public port",
            "hosts": {
                "mac-mini-old": "Tailnet only, SSH from the old cluster"
            },
            "here": {
                "web-server": "Port 8080 shared on the tailnet"
            },
            "tab": "network"
        },
        {
            "id": "awake",
            "name": "Keep awake",
            "ic": "moon",
            "hostOnly": 1,
            "all": "While machines run",
            "hosts": {
                "mac-mini": "Until 18:00, then while machines run",
                "macbook-pro": "While it is plugged in"
            }
        },
        {
            "id": "virtual",
            "name": "Virtualization",
            "ic": "cube",
            "hostOnly": 1,
            "all": "Keep 8 GB for macOS",
            "hosts": {
                "mac-mini": "Keep 9 GB for macOS",
                "macbook-pro": "Keep 11 GB for macOS",
                "mac-mini-old": "Keep 6 GB for macOS"
            }
        },
        {
            "id": "backups",
            "name": "Backups",
            "ic": "save",
            "here": {
                "mac-mini": "Time Machine, every hour",
                "development-linux": "Every night at 03:00, 7 kept",
                "web-server": "Every hour, 24 kept"
            },
            "tab": "backups"
        },
        {
            "id": "servers",
            "name": "Servers",
            "ic": "server",
            "here": {
                "web-server": "Checked every 30 s",
                "studio-infrastructure": "Checked every 30 s"
            },
            "tab": "servers"
        }
    ],
    "FOUND": {
        "development-linux:github": {
            "have": "Signed out since yesterday"
        },
        "development-macos:p:Node": {
            "have": "24.10",
            "want": "24.11.1",
            "kind": "Update"
        },
        "development-macos:p:xcodes": {
            "have": "missing",
            "want": "1.6",
            "kind": "Install"
        },
        "mac-mini:diskfree": {
            "have": "14 % free"
        },
        "macbook-pro:updates": {
            "have": "macOS 26.2 waits since Dec 9"
        }
    },
    "EXTRA": {
        "development-macos": [
            {
                "name": "ripgrep",
                "have": "14.1"
            }
        ]
    },
    "UPKEEP_AT": "03:00",
    "SECTORS": [
        "Dev",
        "Design",
        "Video",
        "Finance",
        "Support",
        "Sales",
        "Research",
        "Ops"
    ],
    "NIGHT": -39600000,
    "SILENT": -5520000,
    "AWAY": -259200000,
    "READ_PROGS": -120000
};
