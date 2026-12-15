package de.vinz.openfls.logging

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.slf4j.LoggerFactory
import org.slf4j.MDC

class StructuredLogTest {

    private val slf4jLogger = LoggerFactory.getLogger("de.vinz.openfls.test.StructuredLogTest")
    private val logbackLogger = slf4jLogger as Logger
    private val appender = ListAppender<ILoggingEvent>()

    @BeforeEach
    fun setUp() {
        appender.start()
        logbackLogger.addAppender(appender)
    }

    @AfterEach
    fun tearDown() {
        logbackLogger.level = null
        logbackLogger.detachAppender(appender)
        appender.stop()
        MDC.clear()
    }

    @Test
    fun error_unexpectedException_logsAtErrorWithStacktraceAndRootCause() {
        // Given
        val root = IllegalStateException("db down")
        val exception = RuntimeException("wrapper failed", root)

        // When
        StructuredLog.error(slf4jLogger, "application.request.failed", exception)

        // Then
        assertThat(appender.list).hasSize(1)
        val event = appender.list.single()
        assertThat(event.level).isEqualTo(Level.ERROR)
        assertThat(event.throwableProxy).isNotNull
        assertThat(event.throwableProxy.className).isEqualTo("java.lang.RuntimeException")
        assertThat(event.formattedMessage).isEqualTo("application.request.failed failed")
        assertThat(fields(event))
            .containsEntry("event_name", "application.request.failed")
            .containsEntry("outcome", "failure")
            .containsEntry("exception.message", "wrapper failed")
    }

    @Test
    fun error_expectedIllegalArgumentException_logsAtWarnWithStacktrace() {
        // Given
        val exception = IllegalArgumentException("no permission to change the role")

        // When
        StructuredLog.error(slf4jLogger, "application.request.failed", exception)

        // Then
        val event = appender.list.single()
        assertThat(event.level).isEqualTo(Level.WARN)
        assertThat(event.throwableProxy).isNotNull
    }

    @Test
    fun error_projectInternalException_logsAtWarn() {
        // Given
        val exception = ProjectException("end before start")

        // When
        StructuredLog.error(slf4jLogger, "application.request.failed", exception)

        // Then
        assertThat(appender.list.single().level).isEqualTo(Level.WARN)
    }

    @Test
    fun error_expectedRootCauseInsideUnexpectedWrapper_logsAtWarn() {
        // Given
        val exception = RuntimeException("wrapper", IllegalArgumentException("bad input"))

        // When
        StructuredLog.error(slf4jLogger, "application.request.failed", exception)

        // Then
        assertThat(appender.list.single().level).isEqualTo(Level.WARN)
    }

    @Test
    fun error_exceptionMessageWithControlCharacters_isSanitizedAgainstLogInjection() {
        // Given
        val exception = RuntimeException("line1\nERROR forged-second-line\rwith\ttabs")

        // When
        StructuredLog.error(slf4jLogger, "evt", exception)

        // Then
        val rendered = fields(appender.list.single())["exception.message"] as String
        assertThat(rendered).doesNotContain("\n").doesNotContain("\r").doesNotContain("\t")
        assertThat(rendered).isEqualTo("line1_ERROR forged-second-line_with_tabs")
    }

    @Test
    fun error_databaseException_doesNotLogItsMessage() {
        // Given
        val exception = org.springframework.dao.DataIntegrityViolationException("Key (email)=(max@example.org) already exists")

        // When
        StructuredLog.error(slf4jLogger, "evt", exception)

        // Then
        assertThat(fields(appender.list.single())["exception.message"] as String).doesNotContain("max").doesNotContain("example")
    }

    @Test
    fun error_nullExceptionMessage_rendersNonePlaceholder() {
        // Given
        val exception = NullPointerException()

        // When
        StructuredLog.error(slf4jLogger, "evt", exception)

        // Then
        assertThat(fields(appender.list.single())).containsEntry("exception.message", "none")
    }

    @Test
    fun error_withRequestContextInMdc_carriesContextInMdcOfTheEvent() {
        // Given
        MDC.put(StructuredLog.MDC_CORRELATION_ID, "abc-123")
        MDC.put(StructuredLog.MDC_HTTP_METHOD, "POST")
        MDC.put(StructuredLog.MDC_HTTP_PATH, "/api/employees")

        // When
        StructuredLog.error(slf4jLogger, "evt", RuntimeException("x"))

        // Then
        assertThat(appender.list.single().mdcPropertyMap)
            .containsEntry("correlation_id", "abc-123")
            .containsEntry("http.method", "POST")
            .containsEntry("http.path", "/api/employees")
    }

    @Test
    fun request_clientError_logsWarnWithReadableMessageAndStatusFields() {
        // Given
        val httpLogger = LoggerFactory.getLogger("de.vinz.openfls.http") as Logger
        val httpAppender = ListAppender<ILoggingEvent>().also { it.start(); httpLogger.addAppender(it) }

        try {
            // When
            StructuredLog.request("GET", "/api/hour_types", 401, 17)

            // Then
            val event = httpAppender.list.single()
            assertThat(event.level).isEqualTo(Level.WARN)
            assertThat(event.formattedMessage).isEqualTo("GET /api/hour_types -> 401 in 17 ms")
            assertThat(fields(event))
                .containsEntry("event_name", "http.request.completed")
                .containsEntry("outcome", "denied")
                .containsEntry("http.status", 401)
                .containsEntry("duration_ms", 17L)
        } finally {
            httpLogger.detachAppender(httpAppender)
        }
    }

    @Test
    fun performance_slowCall_logsInfoWithMarkerAndDuration() {
        // Given
        logbackLogger.level = Level.DEBUG

        // When
        StructuredLog.performance(slf4jLogger, "getAll", 750, 500)

        // Then
        val event = appender.list.single()
        assertThat(event.level).isEqualTo(Level.INFO)
        assertThat(event.formattedMessage).isEqualTo("[performance-log] getAll took 750 ms")
        assertThat(fields(event)).containsEntry("duration_ms", 750L).containsEntry("slow", true)
    }

    @Test
    fun performance_fastCall_logsOnlyAtDebug() {
        // Given
        logbackLogger.level = Level.DEBUG

        // When
        StructuredLog.performance(slf4jLogger, "getAll", 20, 500)

        // Then
        assertThat(appender.list.single().level).isEqualTo(Level.DEBUG)
    }

    @Test
    fun performance_fastCallAtInfoLevel_isNotLogged() {
        // Given
        logbackLogger.level = Level.INFO

        // When
        StructuredLog.performance(slf4jLogger, "getAll", 20, 500)

        // Then
        assertThat(appender.list).isEmpty()
    }

    private fun fields(event: ILoggingEvent): Map<String, Any?> =
        event.keyValuePairs.associate { it.key to it.value }

    private class ProjectException(message: String) : Exception(message)
}
