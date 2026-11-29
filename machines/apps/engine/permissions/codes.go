package permissions

import "github.com/jterrazz/studio-station/apps/engine/core/fail"

const (
	NotReported fail.Code = "permissions.not-reported"
	CannotAsk   fail.Code = "permissions.cannot-ask-here"
)

func Refusal(code fail.Code, id ID, why string) *fail.Error {
	return fail.New(fail.Refused, code, string(id), map[string]string{"why": why})
}

func WhyNotAsked(id ID, overSSH bool) string {
	// invariant: the engine asks macOS only for what macOS charges to it,
	// and only where macOS can show its question; every other permission
	// names who asks instead, or when macOS does.
	e := id.entry()
	switch {
	case id == LocalNetwork && overSSH:
		return "this engine was started over ssh, where macOS asks no one and lets it reach no VM"
	case id == LocalNetwork:
		return "this engine has no way to ask macOS for it"
	case e.reader == ReadByWindow:
		return "Spwn's window asks macOS for it, not the engine"
	case e.reader == ReadByMenuBar:
		return "the menu bar asks macOS for it, not the engine"
	}
	return "macOS asks at its use, never before"
}

func WhyNotReported(id ID, s State) string {
	switch id.entry().reader {
	case ReadByEngine:
		return "the engine reads " + id.Word() + " itself"
	case ReadByNoOne:
		return "no app can read " + id.Word() + " before its first use"
	case ReadByWindow, ReadByMenuBar:
	}
	return string(s) + " is no answer macOS gives for " + id.Word()
}
