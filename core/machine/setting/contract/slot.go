package contract

// value: the slot `setting`: what makes a name a setting. It is filled two ways, and the brick knows neither by
// name. By data: an entry of the store of kind `setting` declares the name and the values it takes; the value is
// kept. By code: a program lists a Filler under the name, and its Effect decides and acts.
type Filler struct {
	Key    string
	Effect Effect
}

// value: what setting a value does on a machine, in the words a person reads; an error refuses the value.
type Effect func(machine, value string) (done string, err error)
