package permissions

import "github.com/jterrazz/studio-station/apps/engine/permissions"

type Document struct {
	// value: the read's --json document: its schema, then the listing.
	Schema string `json:"schema"`
	permissions.Listing
}
