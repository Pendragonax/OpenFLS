package de.vinz.openfls.logging

import jakarta.servlet.FilterChain
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.slf4j.MDC
import org.springframework.mock.web.MockHttpServletRequest
import org.springframework.mock.web.MockHttpServletResponse
import org.springframework.security.core.context.SecurityContextHolder
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken

class UserContextLoggingFilterTest {
    private val filter = UserContextLoggingFilter()

    @AfterEach
    fun tearDown() {
        MDC.clear()
        SecurityContextHolder.clearContext()
    }

    @Test
    fun doFilter_authenticatedUser_putsUserIdIntoMdcForTheRestOfTheRequest() {
        // Given
        val jwt = Jwt.withTokenValue("t").header("alg", "none").claim("id", "7").build()
        SecurityContextHolder.getContext().authentication = JwtAuthenticationToken(jwt)
        var seenInChain: String? = null
        val chain = FilterChain { _, _ -> seenInChain = MDC.get(StructuredLog.MDC_USER_ID) }

        // When
        filter.doFilter(MockHttpServletRequest("POST", "/api/x"), MockHttpServletResponse(), chain)

        // Then: auch nach der Kette noch gesetzt, damit RequestLoggingFilter es beim Loggen sieht
        assertThat(seenInChain).isEqualTo("7")
        assertThat(MDC.get(StructuredLog.MDC_USER_ID)).isEqualTo("7")
    }

    @Test
    fun doFilter_withoutAuthentication_setsNoUserId() {
        // When
        filter.doFilter(MockHttpServletRequest("POST", "/api/login"), MockHttpServletResponse(), FilterChain { _, _ -> })

        // Then
        assertThat(MDC.get(StructuredLog.MDC_USER_ID)).isNull()
    }
}
