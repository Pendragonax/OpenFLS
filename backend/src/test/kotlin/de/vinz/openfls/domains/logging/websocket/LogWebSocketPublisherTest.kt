package de.vinz.openfls.domains.logging.websocket

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.LoggerContext
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.classic.spi.LoggingEvent
import de.vinz.openfls.domains.logging.dto.LogEntryResponse
import de.vinz.openfls.logback.LiveLogAppender
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.kotlin.argumentCaptor
import org.mockito.kotlin.eq
import org.mockito.kotlin.mock
import org.mockito.kotlin.verify
import org.slf4j.LoggerFactory
import org.springframework.messaging.simp.SimpMessagingTemplate
import java.util.concurrent.Executor
import java.util.function.Consumer
import org.mockito.kotlin.never

class LogWebSocketPublisherTest {

    private val context = LoggerFactory.getILoggerFactory() as LoggerContext
    private lateinit var lastPublisher: LogWebSocketPublisher

    private fun registeredConsumer(template: SimpMessagingTemplate, subscribed: Boolean = true): Consumer<ILoggingEvent> {
        val publisher = LogWebSocketPublisher(template)
        publisher.executor = Executor { it.run() }
        if (subscribed) publisher.registerSubscription("session-1", "sub-0")
        publisher.registerLiveLogConsumer()
        lastPublisher = publisher
        @Suppress("UNCHECKED_CAST")
        return context.getObject(LiveLogAppender.CONTEXT_KEY) as Consumer<ILoggingEvent>
    }

    private fun event(message: String, throwable: Throwable?): LoggingEvent =
        LoggingEvent("fqcn", context.getLogger("de.vinz.openfls.test"), Level.ERROR, message, throwable, emptyArray())

    @Test
    fun liveEntry_withThrowable_publishesRenderedStacktraceAndPlainMessage() {
        // Given
        val template = mock<SimpMessagingTemplate>()
        val consumer = registeredConsumer(template)

        // When
        consumer.accept(event("demo failed", RuntimeException("boom", IllegalStateException("root cause"))))

        // Then
        val captor = argumentCaptor<LogEntryResponse>()
        verify(template).convertAndSend(eq(LogWebSocketTopic.LIVE_ENTRIES), captor.capture())
        val published = captor.firstValue
        assertThat(published.message).isEqualTo("demo failed")
        assertThat(published.stacktrace)
            .contains("java.lang.RuntimeException: boom")
            .contains("Caused by: java.lang.IllegalStateException: root cause")
    }

    @Test
    fun liveEntry_withoutThrowable_publishesNullStacktrace() {
        // Given
        val template = mock<SimpMessagingTemplate>()
        val consumer = registeredConsumer(template)

        // When
        consumer.accept(event("just an info", null))

        // Then
        val captor = argumentCaptor<LogEntryResponse>()
        verify(template).convertAndSend(eq(LogWebSocketTopic.LIVE_ENTRIES), captor.capture())
        assertThat(captor.firstValue.stacktrace).isNull()
    }

    @Test
    fun liveEntry_withoutSubscribers_isNotProcessedAtAll() {
        // Given
        val template = mock<SimpMessagingTemplate>()
        val consumer = registeredConsumer(template, subscribed = false)

        // When
        consumer.accept(event("nobody listens", null))

        // Then
        verify(template, never()).convertAndSend(eq(LogWebSocketTopic.LIVE_ENTRIES), org.mockito.kotlin.any<Any>())
    }

    @Test
    fun liveEntry_afterSessionDisconnect_stopsPublishing() {
        // Given
        val template = mock<SimpMessagingTemplate>()
        val consumer = registeredConsumer(template)
        lastPublisher.unregisterSession("session-1")

        // When
        consumer.accept(event("too late", null))

        // Then
        verify(template, never()).convertAndSend(eq(LogWebSocketTopic.LIVE_ENTRIES), org.mockito.kotlin.any<Any>())
    }

    @Test
    fun liveEntry_withStructuredFields_publishesThem() {
        // Given
        val template = mock<SimpMessagingTemplate>()
        val consumer = registeredConsumer(template)
        val event = event("GET /api/x -> 401 in 17 ms", null)
        event.addKeyValuePair(org.slf4j.event.KeyValuePair("event_name", "http.request.completed"))
        event.mdcPropertyMap = mapOf("correlation_id" to "corr-1")

        // When
        consumer.accept(event)

        // Then
        val captor = argumentCaptor<LogEntryResponse>()
        verify(template).convertAndSend(eq(LogWebSocketTopic.LIVE_ENTRIES), captor.capture())
        assertThat(captor.firstValue.eventName).isEqualTo("http.request.completed")
        assertThat(captor.firstValue.correlationId).isEqualTo("corr-1")
    }
}
