import Foundation
@preconcurrency import UserNotifications

// value: what lets a notice be shown while the app is in front, as it is when it is not.
final class Presenter: NSObject, UNUserNotificationCenterDelegate, @unchecked Sendable {
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification
    ) async -> UNNotificationPresentationOptions {
        [.banner, .list]
    }
}

enum Notices {
    nonisolated(unsafe) static var presenter: Presenter?

    // invariant: macOS lets the app post when the owner allowed its notifications, or let them arrive quietly; any
    // invariant: other state, the one never asked included, posts nothing.
    static func allowed(_ status: UNAuthorizationStatus) -> Bool {
        status == .authorized || status == .provisional
    }

    // invariant: a notice is posted as the engine wrote it, only while macOS says the app may post, and only from the
    // invariant: app itself: a process that is no app bundle posts nothing. Nothing here asks the permission: it is
    // invariant: the owner's, given in System Settings.
    static func post(title: String, body: String) {
        guard Bundle.main.bundleIdentifier != nil, Bundle.main.bundleURL.pathExtension == "app" else { return }
        let center = UNUserNotificationCenter.current()
        if presenter == nil {
            presenter = Presenter()
            center.delegate = presenter
        }
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        let request = UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil)
        Task {
            let settings = await center.notificationSettings()
            guard allowed(settings.authorizationStatus) else { return }
            try? await center.add(request)
        }
    }
}

@_cdecl("spwn_notices_post")
public func spwnNoticesPost(_ title: UnsafePointer<CChar>, _ body: UnsafePointer<CChar>) {
    let title = String(cString: title)
    let body = String(cString: body)
    DispatchQueue.main.async {
        Notices.post(title: title, body: body)
    }
}
