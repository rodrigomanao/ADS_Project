package metro.notification;

import java.io.Closeable;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/** A TCP link to a container that a test can cut and restore; while cut, connections are refused. */
public final class Link {

    private final String host;
    private final int target;
    private final int port;
    private final Set<Socket> sockets = ConcurrentHashMap.newKeySet();
    private volatile int silenced;
    private volatile int connections;
    private ServerSocket server;

    /** Starts cut or not. */
    public Link(String host, int target, boolean open) {
        this.host = host;
        this.target = target;
        try (ServerSocket free = new ServerSocket(0, 50, InetAddress.getLoopbackAddress())) {
            port = free.getLocalPort();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
        if (open) {
            restore();
        }
    }

    public int port() {
        return port;
    }

    /** Accepts connections again. */
    public synchronized void restore() {
        if (server != null) {
            return;
        }
        try {
            ServerSocket opened = new ServerSocket();
            opened.setReuseAddress(true);
            opened.bind(new InetSocketAddress(InetAddress.getLoopbackAddress(), port));
            server = opened;
            Thread.ofVirtual().start(() -> accept(opened));
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Ends every connection and refuses new ones. */
    public synchronized void cut() {
        if (server != null) {
            close(server);
            server = null;
        }
        drop();
    }

    /** Ends every connection; new ones are accepted. */
    public void drop() {
        sockets.forEach(Link::close);
        sockets.clear();
    }

    /** The connections stay open and nothing passes any more, as when a network loses them; new ones work. */
    public void silence() {
        silenced = connections;
    }

    private void accept(ServerSocket opened) {
        while (!opened.isClosed()) {
            try {
                Socket in = opened.accept();
                sockets.add(in);
                Socket out = new Socket(host, target);
                sockets.add(out);
                int number = ++connections;
                Thread.ofVirtual().start(() -> copy(number, in, out));
                Thread.ofVirtual().start(() -> copy(number, out, in));
            } catch (IOException e) {
                continue; // cut, or the container did not answer
            }
        }
    }

    private void copy(int number, Socket from, Socket to) {
        try (from; to) {
            InputStream in = from.getInputStream();
            OutputStream out = to.getOutputStream();
            byte[] buffer = new byte[8192];
            for (int read = in.read(buffer); read >= 0; read = in.read(buffer)) {
                if (number > silenced) {
                    out.write(buffer, 0, read);
                    out.flush();
                }
            }
        } catch (IOException e) {
            return; // the other side ended
        }
    }

    private static void close(Closeable closeable) {
        try {
            closeable.close();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }
}
