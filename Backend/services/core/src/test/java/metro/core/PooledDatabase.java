package metro.core;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;

/**
 * A migrated database with a small pool: these tests run hundreds of statements, and a new TCP connection for each
 * one sometimes times out on Docker for Windows.
 */
public final class PooledDatabase {

    private PooledDatabase() {
    }

    public static HikariDataSource migrated() {
        HikariConfig config = new HikariConfig();
        config.setDataSource(PostgresTestSupport.migratedDatabase());
        config.setMaximumPoolSize(14);
        config.setMinimumIdle(0);
        config.setIdleTimeout(10_000);
        return new HikariDataSource(config);
    }
}
