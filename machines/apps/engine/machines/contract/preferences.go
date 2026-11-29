package contract

import (
	core "github.com/jterrazz/studio-station/apps/engine/core/contract"
	"github.com/jterrazz/studio-station/apps/engine/machines"
)

const GroupMacs = "macs"

type MacsPrefs struct{ p core.Preferences }

func Macs(p core.Preferences) MacsPrefs { return MacsPrefs{p: p} }

func (h MacsPrefs) Get() (map[string]machines.MacRecord, error) {
	var macs map[string]machines.MacRecord
	err := h.p.Read(GroupMacs, &macs)
	return macs, err
}

func (h MacsPrefs) Set(macs map[string]machines.MacRecord) error { return h.p.Write(GroupMacs, macs) }
