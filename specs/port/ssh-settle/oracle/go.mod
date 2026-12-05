module oracle.local/sshsettle

go 1.27.3

require (
	golang.org/x/crypto v0.59.0
	spwn.sh v0.0.0
)

require (
	go.yaml.in/yaml/v3 v3.0.5 // indirect
	golang.org/x/sys v0.50.0 // indirect
)

replace spwn.sh => ../../../..
