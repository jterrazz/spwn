package page

import (
	"encoding/json"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/awake/contract"
)

var say = contract.Say

// value: the terms the page offers, each as `awake.keep` takes it, after Off.
var terms = []struct {
	label, asked string
	seconds      int
}{
	{"30 min", "30m", 1800},
	{"1 h", "1h", 3600},
	{"4 h", "4h", 14400},
	{"24 h", "24h", 86400},
}

// value: the term a switch asks when nothing holds the Mac.
const offered = "1h"

// value: the title of the form of an answer that names no machine.
const unnamed = "This machine"

// invariant: the presenter is pure: it folds what `awake.show` answered into the Awake page of one Mac, as the
// desktop draws it: a form of the terms with the one that holds picked, Off when none does; the battery switch on a
// Mac that has one; beside it, what holds now, the lid included. It says no moment, since the answer gives none, and
// offers no switch of the lid, which asks the rights of an administrator.
func Awake(answer json.RawMessage) (extension.Document, error) {
	var shown contract.Awake
	if err := json.Unmarshal(answer, &shown); err != nil {
		return extension.Document{}, err
	}
	kept, asked := shown.Kept, offered
	options := []extension.Choosing{{Action: ask(shown.Machine, "Off", nil, contract.Off.Name), Picked: kept == nil}}
	for _, term := range terms {
		picked := kept != nil && kept.For == term.seconds
		if picked {
			asked = term.asked
		}
		options = append(options, extension.Choosing{Action: ask(shown.Machine, term.label, keep(term.asked, kept != nil && kept.Battery), contract.Keep.Name), Picked: picked})
	}
	detail := "From 1 minute to 24 hours, then it ends by itself"
	if !shown.Battery {
		detail = shown.Machine + " has no battery: it is kept on its power adapter alone"
	}
	rows := []extension.Setting{{Label: "Keep awake", Detail: detail, Control: extension.Choice{Options: options}}}
	if shown.Battery {
		stays := kept != nil && kept.Battery
		rows = append(rows, extension.Setting{
			Label:   "Also on battery",
			Detail:  "Otherwise unplugging ends it",
			Control: extension.Switch{On: stays, Press: ask(shown.Machine, "Also on battery", keep(asked, !stays), contract.Keep.Name)},
		})
	}
	var badge extension.Cell = extension.Badge{Text: "Sleeps normally", Tone: extension.Plain}
	split := extension.Split{Main: []extension.Block{}, Side: []extension.Block{}}
	document := extension.Document{Says: "Keeps a Mac from sleeping while Spwn is open. A machine follows its Mac."}
	if kept != nil {
		left := kept.Left
		badge = extension.Badge{Text: "Awake · " + say(left) + " left", Tone: extension.OK}
		unplugged, closed := "ends it", "ends it"
		if kept.Battery {
			unplugged = "stays awake"
		}
		if kept.Lid {
			closed = "stays awake"
		}
		split.Side = append(split.Side, extension.Facts{Title: "Now on " + shown.Machine, Facts: []extension.Fact{
			{Label: "Kept for", Value: extension.Text{Quiet: true, Text: say(kept.For)}},
			{Label: "Ends", Value: extension.Text{Quiet: true, Text: "in " + say(left)}},
			{Label: "Lid closed", Value: extension.Text{Quiet: true, Text: closed}},
			{Label: "Unplugged", Value: extension.Text{Quiet: true, Text: unplugged}},
		}})
		end := ask(shown.Machine, "End now", nil, contract.Off.Name)
		end.Weight = "danger"
		document.Actions = []extension.Button{end}
	}
	title := shown.Machine
	if title == "" {
		title = unnamed
	}
	split.Main = append(split.Main, extension.Form{Title: title, Aside: badge, Rows: rows})
	document.Blocks = []extension.Block{split}
	return document, nil
}

func keep(asked string, battery bool) map[string]string {
	arguments := map[string]string{"for": asked}
	if battery {
		arguments["battery"] = "true"
	}
	return arguments
}

func ask(machine, label string, arguments map[string]string, call string) extension.Ask {
	return extension.Ask{Call: call, Label: label, Weight: "plain", Asks: extension.Asks{Kind: extension.AsksNothing}, Arguments: arguments, Target: machine}
}
