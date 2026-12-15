package de.vinz.openfls.domains.logging.websocket

import ch.qos.logback.classic.LoggerContext
import ch.qos.logback.classic.spi.ILoggingEvent
import de.vinz.openfls.domains.logging.dto.LogEntryResponse
import de.vinz.openfls.domains.logging.service.LogEntryParser
import de.vinz.openfls.logback.JsonLogLayout
import de.vinz.openfls.logback.LiveLogAppender
import jakarta.annotation.PostConstruct
import jakarta.annotation.PreDestroy
import org.slf4j.LoggerFactory
import org.springframework.context.event.EventListener
import org.springframework.messaging.simp.SimpMessagingTemplate
import org.springframework.messaging.simp.stomp.StompHeaderAccessor
import org.springframework.stereotype.Component
import org.springframework.web.socket.messaging.SessionDisconnectEvent
import org.springframework.web.socket.messaging.SessionSubscribeEvent
import org.springframework.web.socket.messaging.SessionUnsubscribeEvent
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executor
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.function.Consumer

/**
 * Sendet neue Logeintraege an angemeldete Admin-Clients.
 *
 * Der Log-Thread bleibt unbelastet: Ohne Abonnenten passiert nichts, mit Abonnenten wird das
 * Ereignis nur uebergabefertig gemacht und von einem eigenen Thread serialisiert und gesendet.
 * Ist die Warteschlange voll, werden Live-Eintraege verworfen (die Datei bleibt vollstaendig).
 */
@Component
class LogWebSocketPublisher(private val messagingTemplate: SimpMessagingTemplate) {
    private val layout = JsonLogLayout()

    /** `sessionId|subscriptionId` aller aktiven Abonnements auf [LogWebSocketTopic.LIVE_ENTRIES]. */
    private val subscriptions = ConcurrentHashMap.newKeySet<String>()

    private val worker = ThreadPoolExecutor(
        1, 1, 0L, TimeUnit.MILLISECONDS,
        ArrayBlockingQueue(QUEUE_CAPACITY),
        { runnable -> Thread(runnable, WORKER_THREAD_NAME).apply { isDaemon = true } },
        ThreadPoolExecutor.DiscardPolicy(),
    )

    /** Tests ersetzen ihn durch einen synchronen Executor. */
    internal var executor: Executor = worker

    private val liveEventConsumer = Consumer<ILoggingEvent> { event ->
        // Eigene Meldungen des Senders nicht erneut senden (Rueckkopplung bei DEBUG).
        if (subscriptions.isEmpty() || event.threadName == WORKER_THREAD_NAME) return@Consumer
        // Fixiert MDC und Meldung im Log-Thread; die Verarbeitung folgt im Worker.
        event.prepareForDeferredProcessing()
        executor.execute { LogEntryParser.parseStart(layout.doLayout(event).trimEnd())?.let(::publish) }
    }

    @PostConstruct
    fun registerLiveLogConsumer() {
        (LoggerFactory.getILoggerFactory() as LoggerContext)
            .putObject(LiveLogAppender.CONTEXT_KEY, liveEventConsumer)
    }

    @PreDestroy
    fun shutdown() {
        worker.shutdownNow()
    }

    fun publish(entry: LogEntryResponse) {
        messagingTemplate.convertAndSend(LogWebSocketTopic.LIVE_ENTRIES, entry)
    }

    @EventListener
    fun onSubscribe(event: SessionSubscribeEvent) {
        val headers = StompHeaderAccessor.wrap(event.message)
        if (headers.destination == LogWebSocketTopic.LIVE_ENTRIES) registerSubscription(headers.sessionId, headers.subscriptionId)
    }

    @EventListener
    fun onUnsubscribe(event: SessionUnsubscribeEvent) {
        val headers = StompHeaderAccessor.wrap(event.message)
        subscriptions.remove(key(headers.sessionId, headers.subscriptionId))
    }

    @EventListener
    fun onDisconnect(event: SessionDisconnectEvent) {
        unregisterSession(event.sessionId)
    }

    internal fun registerSubscription(sessionId: String?, subscriptionId: String?) {
        subscriptions.add(key(sessionId, subscriptionId))
    }

    internal fun unregisterSession(sessionId: String?) {
        subscriptions.removeIf { it.startsWith("$sessionId|") }
    }

    private fun key(sessionId: String?, subscriptionId: String?) = "$sessionId|$subscriptionId"

    private companion object {
        const val WORKER_THREAD_NAME = "live-log-publisher"
        const val QUEUE_CAPACITY = 1000
    }
}
