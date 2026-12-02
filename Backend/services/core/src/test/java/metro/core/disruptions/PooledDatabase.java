package metro.core.disruptions;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import javax.sql.DataSource;
import metro.core.PostgresTestSupport;

/**
 * A migrated database with a small pool: these tests run hundreds of statements, and a new TCP connection for each
 * one sometimes times out on Docker for Windows.
 */
final class PooledDatabase {

    private PooledDatabase() {
    }

    static DataSource migrated() {
        HikariConfig config = new HikariConfig();
        config.setDataSource(PostgresTestSupport.migratedDatabase());
        config.setMaximumPoolSize(14);
        config.setMinimumIdle(0);
        config.setIdleTimeout(10_000);
        return new HikariDataSource(config);
    }
}
