package de.vinz.openfls.logging

import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import de.vinz.openfls.common.web.PerformanceLoggingService
import de.vinz.openfls.common.web.WebConfiguration
import de.vinz.openfls.domains.institutions.InstitutionController
import de.vinz.openfls.domains.institutions.service.InstitutionDeletionService
import de.vinz.openfls.domains.institutions.service.InstitutionService
import de.vinz.openfls.domains.permissions.service.AccessService
import de.vinz.openfls.security.SecurityConfiguration
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest
import org.springframework.context.annotation.Import
import org.springframework.http.MediaType
import org.springframework.security.core.userdetails.UserDetailsService
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.post

/** Prueft die echte Filterkette: der Request-Log-Eintrag traegt `user_id`, obwohl der Security-Kontext dann schon geleert ist. */
@WebMvcTest(
    InstitutionController::class,
    properties = ["jwt.private-key=classpath:private.key", "jwt.public-key=classpath:public.key"],
)
@Import(SecurityConfiguration::class, WebConfiguration::class)
class UserIdInRequestLogWebMvcTest {

    @Autowired
    lateinit var mockMvc: MockMvc

    @MockitoBean lateinit var userDetailsService: UserDetailsService
    @MockitoBean lateinit var institutionService: InstitutionService
    @MockitoBean lateinit var institutionDeletionService: InstitutionDeletionService
    @MockitoBean lateinit var accessService: AccessService
    @MockitoBean lateinit var performanceLoggingService: PerformanceLoggingService

    private val httpLogger = LoggerFactory.getLogger("de.vinz.openfls.http") as Logger
    private val appender = ListAppender<ILoggingEvent>()

    @BeforeEach
    fun setUp() {
        appender.start()
        httpLogger.addAppender(appender)
    }

    @AfterEach
    fun tearDown() {
        httpLogger.detachAppender(appender)
        appender.stop()
    }

    @Test
    fun writeRequest_withToken_requestLogCarriesUserId() {
        // When
        mockMvc.post("/api/institutions") {
            with(jwt().jwt { it.claim("id", "7") })
            contentType = MediaType.APPLICATION_JSON
            content = "{}"
        }

        // Then
        val event = appender.list.single { it.loggerName == "de.vinz.openfls.http" }
        assertThat(event.mdcPropertyMap).containsEntry("user_id", "7")
    }

    @Test
    fun writeRequest_withoutToken_requestLogHasNoUserId() {
        // When
        mockMvc.post("/api/institutions") {
            contentType = MediaType.APPLICATION_JSON
            content = "{}"
        }

        // Then
        val event = appender.list.single { it.loggerName == "de.vinz.openfls.http" }
        assertThat(event.mdcPropertyMap).doesNotContainKey("user_id")
    }
}
