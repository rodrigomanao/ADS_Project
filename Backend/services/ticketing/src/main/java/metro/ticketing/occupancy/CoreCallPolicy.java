package metro.ticketing.occupancy;

import io.github.resilience4j.circuitbreaker.CallNotPermittedException;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import io.github.resilience4j.circuitbreaker.CircuitBreakerConfig;
import io.github.resilience4j.retry.Retry;
import io.github.resilience4j.retry.RetryConfig;
import java.time.Duration;

/**
 * How ticketing calls core synchronously (tech-stack.md: timeout, retry and circuit breaker). Only a passing
 * failure ({@link TripCatalogue.CoreUnavailableException}: no answer, a timeout or a 5xx) is retried and counted by
 * the circuit; a refusal (4xx) is an answer.
 *
 * @param maxAttempts  attempts of one call, the first included
 * @param retryWait    wait between attempts
 * @param window       calls the circuit looks back on
 * @param minimumCalls calls before the circuit may open
 * @param failureRate  percentage of failed calls in the window that opens the circuit
 * @param openWait     how long the circuit stays open before one trial call
 */
public record CoreCallPolicy(int maxAttempts, Duration retryWait, int window, int minimumCalls, float failureRate,
        Duration openWait) {

    Retry retry(String name) {
        return Retry.of(name, RetryConfig.custom()
                .maxAttempts(maxAttempts)
                .waitDuration(retryWait)
                .retryExceptions(TripCatalogue.CoreUnavailableException.class)
                .ignoreExceptions(CallNotPermittedException.class)
                .build());
    }

    CircuitBreaker circuitBreaker(String name) {
        return CircuitBreaker.of(name, CircuitBreakerConfig.custom()
                .slidingWindowType(CircuitBreakerConfig.SlidingWindowType.COUNT_BASED)
                .slidingWindowSize(window)
                .minimumNumberOfCalls(minimumCalls)
                .failureRateThreshold(failureRate)
                .waitDurationInOpenState(openWait)
                .permittedNumberOfCallsInHalfOpenState(1)
                .recordExceptions(TripCatalogue.CoreUnavailableException.class)
                .build());
    }
}
