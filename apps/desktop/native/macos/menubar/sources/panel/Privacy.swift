import AppKit

// invariant: the app opens System Settings alone, on two panes. This one is Privacy & Security, which holds the list of Local
// invariant: Network where the owner grants what macOS dropped. macOS has no address for that list (its own settings
// invariant: name none), so the window's button says where it opens and its sentence where to go from there.
@_cdecl("spwn_local_network_open")
public func spwnLocalNetworkOpen() {
    show("x-apple.systempreferences:com.apple.preference.security")
}

// value: the list of the notifications, where alone the owner turns on what he once refused.
@_cdecl("spwn_notifications_open")
public func spwnNotificationsOpen() {
    show("x-apple.systempreferences:com.apple.Notifications-Settings.extension")
}

private func show(_ address: String) {
    guard let pane = URL(string: address) else {
        return
    }
    DispatchQueue.main.async {
        _ = NSWorkspace.shared.open(pane)
    }
}
