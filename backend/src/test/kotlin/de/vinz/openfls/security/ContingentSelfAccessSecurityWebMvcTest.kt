package de.vinz.openfls.security

import de.vinz.openfls.common.web.PerformanceLoggingService
import de.vinz.openfls.common.web.WebConfiguration
import de.vinz.openfls.domains.contingents.ContingentController
import de.vinz.openfls.domains.contingents.ContingentEvaluationController
import de.vinz.openfls.domains.contingents.service.ContingentCalendarService
import de.vinz.openfls.domains.contingents.service.ContingentEvaluationService
import de.vinz.openfls.domains.contingents.service.ContingentService
import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.permissions.service.AccessService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.BDDMockito.given
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest
import org.springframework.context.annotation.Import
import org.springframework.security.core.userdetails.UserDetailsService
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get

/**
 * Prueft die echte Filterkette: Mitarbeitende ohne Leitungsrolle duerfen ihre eigenen Kontingente und ihre eigene Auslastung
 * abrufen („Meine Auslastung“); die Controller entscheiden dann ueber sich selbst, Admin und Leitung. Bereichsweite Abfragen bleiben gesperrt.
 */
@WebMvcTest(
    ContingentController::class,
    ContingentEvaluationController::class,
    properties = ["jwt.private-key=classpath:private.key", "jwt.public-key=classpath:public.key"],
)
@Import(SecurityConfiguration::class, WebConfiguration::class)
class ContingentSelfAccessSecurityWebMvcTest {

    @Autowired
    lateinit var mockMvc: MockMvc

    @MockitoBean lateinit var userDetailsService: UserDetailsService
    @MockitoBean lateinit var contingentService: ContingentService
    @MockitoBean lateinit var contingentEvaluationService: ContingentEvaluationService
    @MockitoBean lateinit var contingentCalendarService: ContingentCalendarService
    @MockitoBean lateinit var employeeService: EmployeeService
    @MockitoBean lateinit var accessService: AccessService
    @MockitoBean lateinit var performanceLoggingService: PerformanceLoggingService

    @Test
    fun ownContingents_plainEmployee_reachesController() {
        // Given
        given(accessService.getId()).willReturn(7L)
        given(contingentService.getByEmployeeId(7L, false)).willReturn(emptyList())

        // When
        val status = mockMvc.get("/api/contingents/employee/7") { with(jwt().jwt { it.claim("id", "7") }) }.andReturn().response.status

        // Then
        assertThat(status).isEqualTo(200)
    }

    @Test
    fun otherEmployeesContingents_plainEmployee_isRejectedByController() {
        // Given
        given(accessService.getId()).willReturn(7L)
        given(accessService.canReadEmployee(8L)).willReturn(false)

        // When
        val status = mockMvc.get("/api/contingents/employee/8") { with(jwt().jwt { it.claim("id", "7") }) }.andReturn().response.status

        // Then
        assertThat(status).isEqualTo(403)
    }

    @Test
    fun ownEvaluation_plainEmployee_passesSecurityAndReachesController() {
        // Given
        given(accessService.getId()).willReturn(7L)

        // When
        val status = mockMvc.get("/api/contingents/evaluations/institution/1/employee/7/2026") { with(jwt().jwt { it.claim("id", "7") }) }.andReturn().response.status

        // Then: nicht von der Filterkette abgewiesen (der Mock liefert hier keinen Treffer, also kein 403)
        assertThat(status).isNotEqualTo(403)
    }

    @Test
    fun institutionWideContingents_plainEmployee_staysForbidden() {
        // When
        val status = mockMvc.get("/api/contingents/institution/1") { with(jwt().jwt { it.claim("id", "7") }) }.andReturn().response.status

        // Then
        assertThat(status).isEqualTo(403)
    }
}
