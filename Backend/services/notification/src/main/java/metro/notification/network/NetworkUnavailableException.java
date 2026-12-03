package metro.notification.network;

/** core did not answer, or not as its contract says, so a target could not be checked. */
public class NetworkUnavailableException extends RuntimeException {

    public NetworkUnavailableException(String message) {
        super(message);
    }

    public NetworkUnavailableException(String message, Throwable cause) {
        super(message, cause);
    }
}
