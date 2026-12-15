package de.vinz.openfls.logging

import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.slf4j.LoggerFactory
import org.slf4j.MDC
import org.springframework.core.Ordered
import org.springframework.core.annotation.Order
import org.springframework.stereotype.Component
import org.springframework.web.filter.OncePerRequestFilter
import java.util.UUID

/** Adds a correlation id to every request and records security-relevant HTTP outcomes without logging payloads. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
class RequestLoggingFilter : OncePerRequestFilter() {
    // Der STOMP-/WebSocket-Handshake darf nicht durch diesen Filter laufen, sonst
    // scheitert der Upgrade mit HTTP 400. Der Endpunkt liegt unter "/api/ws".
    override fun shouldNotFilter(request: HttpServletRequest): Boolean =
        request.requestURI.startsWith("/api/ws")

    override fun doFilterInternal(request: HttpServletRequest, response: HttpServletResponse, filterChain: FilterChain) {
        // Immer serverseitig erzeugt: eine vom Client vorgegebene Id liesse sich faelschen und
        // wuerde unabhaengige Vorgaenge im Log zusammenfuehren.
        val correlationId = UUID.randomUUID().toString()
        val startedAt = System.nanoTime()
        var requestFailed = false
        MDC.put(StructuredLog.MDC_CORRELATION_ID, correlationId)
        MDC.put(StructuredLog.MDC_HTTP_METHOD, request.method)
        MDC.put(StructuredLog.MDC_HTTP_PATH, request.requestURI)
        response.setHeader("X-Correlation-ID", correlationId)
        try {
            filterChain.doFilter(request, response)
        } catch (ex: Exception) {
            requestFailed = true
            StructuredLog.error(LoggerFactory.getLogger(RequestLoggingFilter::class.java), "http.request.failed", ex)
            throw ex
        } finally {
            val method = request.method
            val status = if (requestFailed) 500 else response.status
            val durationMs = (System.nanoTime() - startedAt) / 1_000_000
            // Fehler stehen im Betriebslog, erfolgreiche Schreibzugriffe einmalig im Audit-Log
            // (nicht doppelt); erfolgreiche Lesezugriffe werden nicht protokolliert.
            if (status >= 400) {
                StructuredLog.request(method, request.requestURI, status, durationMs)
            } else if (method !in SAFE_METHODS) {
                StructuredLog.audit(
                    "http.state_change", "success",
                    extra = mapOf("http.status" to status, "duration_ms" to durationMs),
                )
            }
            MDC.remove(StructuredLog.MDC_CORRELATION_ID)
            MDC.remove(StructuredLog.MDC_HTTP_METHOD)
            MDC.remove(StructuredLog.MDC_HTTP_PATH)
            MDC.remove(StructuredLog.MDC_USER_ID)
        }
    }

    private companion object {
        val SAFE_METHODS = setOf("GET", "HEAD", "OPTIONS")
    }
}
