package de.vinz.openfls.logging

import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.slf4j.MDC
import org.springframework.web.filter.OncePerRequestFilter

/**
 * Schreibt die Id der angemeldeten Person nach der Authentifizierung in den MDC.
 * `RequestLoggingFilter` loggt erst, wenn der Security-Kontext schon geleert ist; ohne diesen
 * Filter fehlt `user_id` im Request- und im Audit-Eintrag. Aufgeraeumt wird im `RequestLoggingFilter`.
 *
 * Bewusst kein Spring-Bean, damit er nicht zusaetzlich als Servlet-Filter registriert wird;
 * er wird in der Security-Filterkette eingehaengt.
 */
class UserContextLoggingFilter : OncePerRequestFilter() {
    override fun doFilterInternal(request: HttpServletRequest, response: HttpServletResponse, filterChain: FilterChain) {
        StructuredLog.currentActorId()?.let { MDC.put(StructuredLog.MDC_USER_ID, it) }
        filterChain.doFilter(request, response)
    }
}
