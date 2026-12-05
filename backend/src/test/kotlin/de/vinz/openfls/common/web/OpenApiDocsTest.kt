package de.vinz.openfls.common.web

import de.vinz.openfls.domains.institutions.InstitutionController
import de.vinz.openfls.domains.institutions.service.InstitutionDeletionService
import de.vinz.openfls.domains.institutions.service.InstitutionService
import de.vinz.openfls.domains.permissions.service.AccessService
import de.vinz.openfls.security.SecurityConfiguration
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springdoc.core.configuration.SpringDocConfiguration
import org.springdoc.core.configuration.SpringDocKotlinConfiguration
import org.springdoc.core.properties.SpringDocConfigProperties
import org.springdoc.webmvc.core.configuration.SpringDocWebMvcConfiguration
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.autoconfigure.ImportAutoConfiguration
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest
import org.springframework.context.annotation.Import
import org.springframework.security.core.userdetails.UserDetailsService
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import java.io.File
import java.util.Properties

@WebMvcTest(
    InstitutionController::class,
    properties = [
        "springdoc.api-docs.enabled=true",
        "jwt.private-key=classpath:private.key",
        "jwt.public-key=classpath:public.key",
    ],
)
@Import(SecurityConfiguration::class, WebConfiguration::class)
@ImportAutoConfiguration(
    SpringDocConfiguration::class,
    SpringDocConfigProperties::class,
    SpringDocWebMvcConfiguration::class,
    SpringDocKotlinConfiguration::class,
)
class OpenApiDocsTest {

    @Autowired
    lateinit var mockMvc: MockMvc

    @MockitoBean
    lateinit var userDetailsService: UserDetailsService

    @MockitoBean
    lateinit var institutionService: InstitutionService

    @MockitoBean
    lateinit var institutionDeletionService: InstitutionDeletionService

    @MockitoBean
    lateinit var accessService: AccessService

    @MockitoBean
    lateinit var performanceLoggingService: PerformanceLoggingService

    @Test
    fun apiDocs_withoutToken_isUnauthorized() {
        mockMvc.get("/api/v3/api-docs").andExpect { status { isUnauthorized() } }
    }

    @Test
    fun apiDocs_withToken_describesRestApi() {
        mockMvc.get("/api/v3/api-docs") { with(jwt()) }.andExpect {
            status { isOk() }
            jsonPath("$.openapi") { exists() }
            jsonPath("$.paths['/api/institutions']") { exists() }
        }
    }

    @Test
    fun apiDocs_areDisabledByDefaultAndEnabledOnlyInDevProfile() {
        // Der Test-Classpath ueberschreibt application.properties; daher direkt aus src/main lesen.
        fun load(name: String) = Properties().apply { File("src/main/resources/$name").inputStream().use { load(it) } }

        assertThat(load("application.properties").getProperty("springdoc.api-docs.enabled")).isEqualTo("false")
        assertThat(load("application.properties").getProperty("springdoc.swagger-ui.enabled")).isEqualTo("false")
        assertThat(load("application-dev.properties").getProperty("springdoc.api-docs.enabled")).isEqualTo("true")
    }
}
