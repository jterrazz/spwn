package contract

import "spwn.sh/core/kernel/failure"

var (
	BadName = failure.Mode{
		Code:   "library.bad-name",
		Type:   failure.Refused,
		When:   "the name is neither a bare name of yours nor `@<source>/<name>`, each part lowercase letters, digits, dots and dashes",
		Repair: "name a file of yours bare, `agent-ready`, and one that ships `@spwn/agent-ready`",
	}
	BadKind = failure.Mode{
		Code:   "library.bad-kind",
		Type:   failure.Refused,
		When:   "the kind is none of the Library's: image, plugin, pack, template, machinefile, agent, team, skill, workflow, project",
		Repair: "give one of the kinds; a kit is a plugin pack now, `pack`",
	}
	NoFile = failure.Mode{
		Code:   "library.no-file",
		Type:   failure.NotFound,
		When:   "the source the name says holds no file of that name; no other source is looked in",
		Repair: "run `library list` to read the names, each with its source",
	}
	NoSource = failure.Mode{
		Code:   "library.no-source",
		Type:   failure.NotFound,
		When:   "this Mac follows no shared source of that name",
		Repair: "run `sources list` to read the names, or follow it with `sources add`",
	}
	Exists = failure.Mode{
		Code:   "library.exists",
		Type:   failure.Refused,
		When:   "a file of yours already holds that name, and the Library never writes over a file of yours",
		Repair: "give another name, or change the file you have by hand",
	}
	NotYours = failure.Mode{
		Code:   "library.not-yours",
		Type:   failure.Refused,
		When:   "the file ships with Spwn or comes from a shared source, so it is not yours to change",
		Repair: "copy it to yours with `library copy`, then change the reference to it",
	}
	Invalid = failure.Mode{
		Code:   "library.invalid",
		Type:   failure.Refused,
		When:   "a file breaks the layout of the Library or names a file no source holds, as each line above says",
		Repair: "change each file by hand as its line says: the Library never rewrites a file of yours",
	}
	Unreadable = failure.Mode{
		Code:   "library.unreadable",
		Type:   failure.Failed,
		When:   "the files of a source could not be read or written",
		Repair: "check the rights of the folder named above, then run it again",
	}
	Reserved = failure.Mode{
		Code:   "sources.reserved",
		Type:   failure.Refused,
		When:   "`spwn` and `yours` are the names of the two sources the program has, and no shared source takes one",
		Repair: "give the shared source another name",
	}
	BadAddress = failure.Mode{
		Code:   "sources.bad-address",
		Type:   failure.Refused,
		When:   "the address is no git repository over https or ssh: a path, `file://`, `http://` and a transport git runs as a program are refused",
		Repair: "give the https or the ssh address of the repository",
	}
	SignedAddress = failure.Mode{
		Code:   "sources.signed-address",
		Type:   failure.Refused,
		When:   "the address carries a sign-in, which would be kept in the memory and printed; it is not repeated here",
		Repair: "give the address without the sign-in: git signs in with your own credentials",
	}
	Taken = failure.Mode{
		Code:   "sources.taken",
		Type:   failure.Refused,
		When:   "a source of that name is already followed at another address, and a source is never written over",
		Repair: "give another name, or remove the one you follow first",
	}
	Unreachable = failure.Mode{
		Code:   "sources.unreachable",
		Type:   failure.Failed,
		When:   "git could not reach the repository or sign in to it, and never asks for a password: what this Mac held of the source is kept as it was",
		Repair: "check the address and that git signs in to it alone, `git ls-remote <address>`, then run it again",
	}
	NotFollowed = failure.Mode{
		Code:   "sources.not-followed",
		Type:   failure.NotFound,
		When:   "this Mac follows no shared source of that name",
		Repair: "run `sources list` to read the names",
	}
	Unkept = failure.Mode{
		Code:   "sources.unkept",
		Type:   failure.Failed,
		When:   "the memory could not keep or read the sources this Mac follows",
		Repair: "open Spwn, then run it again",
	}
)
