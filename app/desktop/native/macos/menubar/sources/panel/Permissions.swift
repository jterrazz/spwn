import Foundation
import LocalAuthentication
import ServiceManagement
@preconcurrency import UserNotifications

// value: what the read of the notifications heard, handed from the queue macOS answers on.
final class Settled: @unchecked Sendable {
    var status: UNAuthorizationStatus?
}

enum Permissions {
    // value: how long the read waits for macOS to say the state of the notifications.
    static let patience: DispatchTimeInterval = .seconds(2)

    // invariant: a permission is said in three words: granted, denied, and not asked; a permission not named in the
    // invariant: answer was not read, and the window says so.
    static func notifications(_ status: UNAuthorizationStatus) -> String {
        switch status {
        case .authorized, .provisional, .ephemeral: return "granted"
        case .denied: return "denied"
        default: return "not-asked"
        }
    }

    static func login(_ status: SMAppService.Status) -> String {
        switch status {
        case .enabled: return "granted"
        case .requiresApproval: return "denied"
        default: return "not-asked"
        }
    }

    // invariant: Touch ID is granted where it can confirm, not asked where no finger is enrolled, unavailable on a Mac
    // invariant: without its sensor, and denied where it is there and refused, as when it is locked out.
    static func touchID(_ refused: Int?) -> String {
        guard let code = refused else { return "granted" }
        switch code {
        case LAError.Code.biometryNotEnrolled.rawValue: return "not-asked"
        case LAError.Code.biometryNotAvailable.rawValue: return "unavailable"
        default: return "denied"
        }
    }

    static func touchID() -> String {
        let context = LAContext()
        var error: NSError?
        if context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error) {
            return touchID(nil)
        }
        return touchID(error?.code ?? LAError.Code.biometryNotAvailable.rawValue)
    }

    // invariant: each read asks macOS nothing it would show: the settings of the notifications, the state of the login
    // invariant: item and whether Touch ID can confirm. macOS keeps each for the bundle id, so a grant given to an
    // invariant: earlier build counts. Local Network has no such read and is left out. A process that is no app
    // invariant: bundle reads no notifications.
    static func read() -> [String: String] {
        var read = ["login": login(SMAppService.mainApp.status), "touch-id": touchID()]
        guard Notices.bundled() else { return read }
        let settled = Settled()
        let heard = DispatchSemaphore(value: 0)
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            settled.status = settings.authorizationStatus
            heard.signal()
        }
        if heard.wait(timeout: .now() + patience) == .success, let status = settled.status {
            read["notifications"] = notifications(status)
        }
        return read
    }
}

@_cdecl("spwn_permissions_read")
public func spwnPermissionsRead() -> UnsafeMutablePointer<CChar>? {
    let data = (try? JSONSerialization.data(withJSONObject: Permissions.read(), options: [.sortedKeys])) ?? Data()
    return strdup(String(decoding: data, as: UTF8.self))
}

@_cdecl("spwn_permissions_free")
public func spwnPermissionsFree(_ text: UnsafeMutablePointer<CChar>?) {
    free(text)
}
