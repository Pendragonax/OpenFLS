package de.vinz.openfls.logging

import jakarta.servlet.FilterChain
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.doThrow
import org.mockito.kotlin.mock
import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import org.slf4j.LoggerFactory
import org.slf4j.MDC
import org.springframework.mock.web.MockFilterChain
import org.springframework.mock.web.MockHttpServletRequest
import org.springframework.mock.web.MockHttpServletResponse

class RequestLoggingFilterTest {

    private val filter = RequestLoggingFilter()

    @AfterEach
    fun tearDown() = MDC.clear()

    @Test
    fun doFilter_generatesCorrelationId_setsHeader_andClearsMdcAfterwards() {
        // Given
        val request = MockHttpServletRequest("GET", "/api/employees")
        val response = MockHttpServletResponse()

        // When
        filter.doFilter(request, response, MockFilterChain())

        // Then
        assertThat(response.getHeader("X-Correlation-ID")).isNotBlank()
        assertThat(MDC.get(StructuredLog.MDC_CORRELATION_ID)).isNull()
        assertThat(MDC.get(StructuredLog.MDC_HTTP_METHOD)).isNull()
        assertThat(MDC.get(StructuredLog.MDC_HTTP_PATH)).isNull()
    }

    @Test
    fun doFilter_userIdSetInsideChain_isClearedAfterwards() {
        // Given
        val request = MockHttpServletRequest("POST", "/api/employees")

        // When
        filter.doFilter(request, MockHttpServletResponse()) { _, _ -> MDC.put(StructuredLog.MDC_USER_ID, "7") }

        // Then
        assertThat(MDC.get(StructuredLog.MDC_USER_ID)).isNull()
    }

    @Test
    fun doFilter_ignoresCorrelationIdSentByTheClient() {
        // Given: eine vom Client gelieferte Id liesse sich faelschen
        val request = MockHttpServletRequest("POST", "/api/employees")
        request.addHeader("X-Correlation-ID", "inbound-corr-1234")
        val response = MockHttpServletResponse()

        // When
        filter.doFilter(request, response, MockFilterChain())

        // Then
        assertThat(response.getHeader("X-Correlation-ID")).isNotBlank().isNotEqualTo("inbound-corr-1234")
    }

    @Test
    fun doFilter_successfulWrite_isLoggedOnceInTheAuditLogWithStatusAndDuration() {
        // When
        val events = capture { filter.doFilter(MockHttpServletRequest("POST", "/api/employees"), MockHttpServletResponse(), MockFilterChain()) }

        // Then
        assertThat(events.map { it.loggerName }).containsExactly("de.vinz.openfls.audit")
        val fields = events.single().keyValuePairs.associate { it.key to it.value }
        assertThat(fields).containsEntry("event_name", "http.state_change").containsEntry("http.status", 200)
        assertThat(fields).containsKey("duration_ms").doesNotContainKey("object_id")
    }

    @Test
    fun doFilter_failedRequest_isLoggedInTheOperationsLogOnly() {
        // Given
        val response = MockHttpServletResponse()
        val chain = FilterChain { _, res -> (res as MockHttpServletResponse).status = 403 }

        // When
        val events = capture { filter.doFilter(MockHttpServletRequest("GET", "/api/employees"), response, chain) }

        // Then
        assertThat(events.map { it.loggerName }).containsExactly("de.vinz.openfls.http")
    }

    @Test
    fun doFilter_successfulRead_isNotLoggedEvenForTheLogAdministration() {
        // When
        val events = capture { filter.doFilter(MockHttpServletRequest("GET", "/api/admin/logs/page"), MockHttpServletResponse(), MockFilterChain()) }

        // Then
        assertThat(events).isEmpty()
    }

    private fun capture(block: () -> Unit): List<ILoggingEvent> {
        val loggers = listOf("de.vinz.openfls.http", "de.vinz.openfls.audit").map { LoggerFactory.getLogger(it) as Logger }
        val appender = ListAppender<ILoggingEvent>().also { it.start() }
        loggers.forEach { it.addAppender(appender) }
        try {
            block()
        } finally {
            loggers.forEach { it.detachAppender(appender) }
        }
        return appender.list
    }

    @Test
    fun doFilter_skipsTheWebSocketHandshake() {
        // Given: STOMP endpoint "/api/ws". The filter
        // must not touch the response, otherwise the upgrade fails with HTTP 400.
        val handshake = MockHttpServletRequest("GET", "/api/ws")
        val handshakeResponse = MockHttpServletResponse()
        val restCall = MockHttpServletRequest("GET", "/api/employees")
        val restResponse = MockHttpServletResponse()

        // When
        filter.doFilter(handshake, handshakeResponse, MockFilterChain())
        filter.doFilter(restCall, restResponse, MockFilterChain())

        // Then: the handshake passed through untouched, the REST call was processed
        assertThat(handshakeResponse.getHeader("X-Correlation-ID")).isNull()
        assertThat(restResponse.getHeader("X-Correlation-ID")).isNotBlank()
    }

    @Test
    fun doFilter_whenChainThrows_propagatesExceptionAndStillClearsMdc() {
        // Given
        val request = MockHttpServletRequest("POST", "/api/employees")
        val response = MockHttpServletResponse()
        val chain = mock<FilterChain> {
            on { doFilter(any(), any()) } doThrow IllegalStateException("downstream boom")
        }

        // When / Then
        assertThatThrownBy { filter.doFilter(request, response, chain) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessage("downstream boom")
        assertThat(MDC.get(StructuredLog.MDC_CORRELATION_ID)).isNull()
        assertThat(MDC.get(StructuredLog.MDC_HTTP_METHOD)).isNull()
        assertThat(MDC.get(StructuredLog.MDC_HTTP_PATH)).isNull()
    }
}
