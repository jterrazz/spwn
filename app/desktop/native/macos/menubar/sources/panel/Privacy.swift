import AppKit

// invariant: the one thing the app opens: System Settings, on Privacy & Security, Local Network, where the owner grants
// invariant: what macOS dropped (plan amendment 137); the window's button to that pane alone reaches it.
@_cdecl("spwn_local_network_open")
public func spwnLocalNetworkOpen() {
    guard let pane = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_LocalNetwork") else {
        return
    }
    DispatchQueue.main.async {
        _ = NSWorkspace.shared.open(pane)
    }
}
