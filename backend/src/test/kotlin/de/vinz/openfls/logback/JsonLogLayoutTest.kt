package de.vinz.openfls.logback

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.LoggerContext
import ch.qos.logback.classic.spi.LoggingEvent
import com.fasterxml.jackson.databind.ObjectMapper
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.slf4j.LoggerFactory
import org.slf4j.event.KeyValuePair

class JsonLogLayoutTest {
    private val context = LoggerFactory.getILoggerFactory() as LoggerContext
    private val layout = JsonLogLayout()

    private fun event(message: String, throwable: Throwable? = null): LoggingEvent =
        LoggingEvent("fqcn", context.getLogger("de.vinz.openfls.test"), Level.WARN, message, throwable, emptyArray())

    @Test
    fun doLayout_writesOneJsonLineWithFlatFieldsFromMdcAndKeyValues() {
        // Given
        val event = event("GET /api/x -> 401 in 17 ms")
        event.mdcPropertyMap = mapOf("correlation_id" to "abc-123")
        event.addKeyValuePair(KeyValuePair("event_name", "http.request.completed"))
        event.addKeyValuePair(KeyValuePair("http.status", 401))

        // When
        val line = layout.doLayout(event)

        // Then
        assertThat(line).endsWith("\n")
        assertThat(line.trimEnd('\n')).doesNotContain("\n")
        val json = ObjectMapper().readTree(line)
        assertThat(json["timestamp"].asText()).matches("\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z")
        assertThat(json["level"].asText()).isEqualTo("WARN")
        assertThat(json["service"].asText()).isEqualTo("open-fls-backend")
        assertThat(json["message"].asText()).isEqualTo("GET /api/x -> 401 in 17 ms")
        assertThat(json["correlation_id"].asText()).isEqualTo("abc-123")
        assertThat(json["event_name"].asText()).isEqualTo("http.request.completed")
        assertThat(json["http.status"].isInt).isTrue()
    }

    @Test
    fun doLayout_messageWithNewlines_staysOnOneLine() {
        // When
        val line = layout.doLayout(event("first\nforged second line"))

        // Then
        assertThat(line.trimEnd('\n')).doesNotContain("\n")
        assertThat(ObjectMapper().readTree(line)["message"].asText()).isEqualTo("first\nforged second line")
    }

    @Test
    fun doLayout_withThrowable_derivesTypesAndStacktrace() {
        // When
        val line = layout.doLayout(event("failed", RuntimeException("boom", IllegalStateException("root"))))

        // Then
        val json = ObjectMapper().readTree(line)
        assertThat(json["exception.type"].asText()).isEqualTo("java.lang.RuntimeException")
        assertThat(json["exception.root_type"].asText()).isEqualTo("java.lang.IllegalStateException")
        assertThat(json["exception.stacktrace"].asText()).contains("Caused by: java.lang.IllegalStateException: root")
    }

    @Test
    fun doLayout_keyValueNamedLikeReservedField_doesNotOverwriteIt() {
        // Given
        val event = event("real message")
        event.addKeyValuePair(KeyValuePair("message", "forged"))

        // When
        val json = ObjectMapper().readTree(layout.doLayout(event))

        // Then
        assertThat(json["message"].asText()).isEqualTo("real message")
    }

    @Test
    fun doLayout_databaseException_masksValuesInStacktrace() {
        // Given
        val exception = RuntimeException(
            "request failed",
            org.springframework.dao.DataIntegrityViolationException("Duplicate entry for Key (email)=(max@example.org)"),
        )

        // When
        val line = layout.doLayout(event("failed", exception))

        // Then
        val stacktrace = ObjectMapper().readTree(line)["exception.stacktrace"].asText()
        assertThat(stacktrace).doesNotContain("max@example.org").doesNotContain("Duplicate entry")
        assertThat(stacktrace)
            .contains("RuntimeException: request failed")
            .contains("Caused by: org.springframework.dao.DataIntegrityViolationException: [message masked]")
            .contains("\tat ")
    }

    @Test
    fun doLayout_longApplicationMessage_isTruncated() {
        // When
        val line = layout.doLayout(event("failed", IllegalStateException("x".repeat(1000))))

        // Then
        val stacktrace = ObjectMapper().readTree(line)["exception.stacktrace"].asText()
        assertThat(stacktrace.lineSequence().first().length).isLessThan(400)
    }
}
