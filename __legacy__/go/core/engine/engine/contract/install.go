package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

type UpgradeInput struct {
	Check   string `json:"check" call:"switch" help:"say whether a newer version exists, and install nothing"`
	Channel string `json:"channel" call:"flag" help:"the line of releases to follow: stable when not given, or beta"`
}

// value: what an upgrade found and did: the version that runs, the newest of its line, whether that one is newer,
// and whether it was installed, in which case Spwn opens again on it once the call has answered.
type Upgrade struct {
	Current   string `json:"current"`
	Latest    string `json:"latest"`
	Newer     bool   `json:"newer"`
	Installed bool   `json:"installed"`
}

var (
	DevBuild = failure.Mode{
		Code:   "engine.dev-build",
		Type:   failure.Refused,
		When:   "this program was built from the sources, so it asks no release and is never upgraded",
		Repair: "build it again from the sources, or install a release",
	}
	AskingOff = failure.Mode{
		Code:   "engine.asking-off",
		Type:   failure.Refused,
		When:   "asking the page of releases is turned off in the configuration, so nothing was asked",
		Repair: "set upgrade.ask to true in the configuration, then run it again",
	}
	BadChannel = failure.Mode{
		Code:   "engine.bad-channel",
		Type:   failure.Refused,
		When:   "the line of releases is neither stable nor beta",
		Repair: "give --channel stable or --channel beta",
	}
	ReleasesUnread = failure.Mode{
		Code:   "engine.releases-unread",
		Type:   failure.Failed,
		When:   "the page of releases did not answer, so nothing was installed",
		Repair: "check that this Mac reaches the internet, then run it again",
	}
	AskCut = failure.Mode{
		Code:   "engine.ask-cut",
		Type:   failure.Failed,
		When:   "the ask was cut short before the page of releases answered, which says nothing of the page, and nothing was installed",
		Repair: "run it again, and let it answer",
	}
	NotInstalled = failure.Mode{
		Code:   "engine.not-installed",
		Type:   failure.Refused,
		When:   "this program does not run from an installed Spwn, so there is no app to replace",
		Repair: "install Spwn with its installer, then upgrade the installed one",
	}
	Unverified = failure.Mode{
		Code:   "engine.unverified",
		Type:   failure.Failed,
		When:   "what was fetched is not what the page of releases names, so nothing of it was installed",
		Repair: "run it again; if it fails the same way, report it with the version named above",
	}
	Unsigned = failure.Mode{
		Code:   "engine.unsigned",
		Type:   failure.Failed,
		When:   "the app fetched does not hold under a strict check of its signature, or is not signed by the team that signed this one, so nothing of it was installed",
		Repair: "run it again; if it fails the same way, report it with the version named above",
	}
	RolledBack = failure.Mode{
		Code:   "engine.rolled-back",
		Type:   failure.Failed,
		When:   "the new version did not answer once it was in place, so the version before is back in its place, and runs",
		Repair: "report it with the version named above, and keep using this one",
	}
	RollbackFailed = failure.Mode{
		Code:   "engine.rollback-failed",
		Type:   failure.Failed,
		When:   "the new version did not answer once it was in place, and the version before could not be put back: the app in place is the new one, and the one before lies beside it under the name said",
		Repair: "quit Spwn, move the app said back to the name of the app in place by hand, then open Spwn again",
	}
	Unfinished = failure.Mode{
		Code:   "engine.unfinished",
		Type:   failure.Refused,
		When:   "a swap before did not finish: a second app still lies beside the app in place, so nothing was fetched",
		Repair: "open Spwn again and let its new version answer, or keep by hand the app that works under the app's name and remove the one said",
	}
)

var UpgradeOf = call.Declaration[UpgradeInput, Upgrade]{
	Name:    "engine.upgrade",
	Summary: "Bring Spwn itself to the newest version of its line: the new app, signed by the team of this one, replaces the one in place in one step and must answer there, then Spwn opens again on it; the one before is kept until the new engine answers, and put back when it does not.",
	Example: "upgrade --check",
	Errors:  []failure.Mode{DevBuild, AskingOff, BadChannel, ReleasesUnread, AskCut, NotInstalled, Unfinished, Unverified, Unsigned, RolledBack, RollbackFailed},
}

// value: what an uninstall took away from this Mac, and what it left there and why, each by where it is.
type Uninstall struct {
	Removed []string `json:"removed"`
	Left    []Left   `json:"left"`
}

type Left struct {
	Path string `json:"path"`
	Why  string `json:"why"`
}

var (
	StillOpen = failure.Mode{
		Code:   "engine.still-open",
		Type:   failure.Refused,
		When:   "Spwn is open, so nothing was taken away",
		Repair: "quit Spwn, then run it again",
	}
	Unremoved = failure.Mode{
		Code:   "engine.unremoved",
		Type:   failure.Failed,
		When:   "a part of Spwn could not be taken away; the parts before it are gone, and it stays with the parts after it",
		Repair: "run it again: what is already gone is skipped",
	}
)

var UninstallOf = call.Declaration[NoInput, Uninstall]{
	Name:    "engine.uninstall",
	Summary: "Take Spwn away from this Mac while it is closed: its app, its command on PATH and what it keeps for itself; the disks of your machines are left, and said where.",
	Example: "uninstall --confirm uninstall",
	Errors:  []failure.Mode{StillOpen, Unremoved},
	Confirm: func(NoInput) confirmation.Action {
		return confirmation.Action{Consequence: "the app of Spwn, its command on PATH, and what it keeps on this Mac: its memory, its log and its items in the keychain"}
	},
	Word: "uninstall",
}
