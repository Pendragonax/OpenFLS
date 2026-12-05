package de.vinz.openfls.domains.contingents

import de.vinz.openfls.common.web.PerformanceLoggingService
import de.vinz.openfls.domains.contingents.dto.EmployeeContingentEvaluationDetailResponse
import de.vinz.openfls.domains.contingents.dto.EmployeeContingentEvaluationResponse
import de.vinz.openfls.domains.contingents.dto.EmployeeContingentEvaluationResult
import de.vinz.openfls.domains.contingents.service.ContingentCalendarService
import de.vinz.openfls.domains.contingents.service.ContingentEvaluationService
import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.permissions.service.AccessService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.BDDMockito.given
import org.mockito.Mockito.never
import org.mockito.kotlin.any
import org.mockito.kotlin.verify
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get

@WebMvcTest(ContingentEvaluationController::class)
@AutoConfigureMockMvc(addFilters = false)
class ContingentEvaluationControllerWebMvcTest {

    @Autowired
    lateinit var mockMvc: MockMvc

    @MockitoBean
    lateinit var contingentEvaluationService: ContingentEvaluationService

    @MockitoBean
    lateinit var accessService: AccessService

    @MockitoBean
    lateinit var performanceLoggingService: PerformanceLoggingService

    @MockitoBean
    lateinit var contingentCalendarService: ContingentCalendarService

    @MockitoBean
    lateinit var employeeService: EmployeeService

    private val detail = EmployeeContingentEvaluationDetailResponse(
        institutionId = 5,
        year = 2026,
        month = 11,
        evaluation = EmployeeContingentEvaluationResponse(10, "Muster", "Max", false, listOf(1.0), listOf(1.0), listOf(1.0), listOf(1.0), listOf(0.0), listOf(0)),
        expectedMinutesMonth = 720,
        expectedMinutesYear = 9000
    )

    @Test
    fun getByInstitution_notLeader_returnsForbidden() {
        given(accessService.isLeader(5L)).willReturn(false)

        val result = mockMvc.get("/api/contingents/evaluations/institution/5/2026").andReturn()

        assertThat(result.response.status).isEqualTo(403)
        verify(contingentEvaluationService, never()).generateContingentEvaluationFor(any(), any(), any())
    }

    @Test
    fun getCsvByInstitution_notLeader_returnsForbidden() {
        given(accessService.isLeader(5L)).willReturn(false)

        val result = mockMvc.get("/api/contingents/evaluations/institution/5/2026/csv") {
            param("metric", "CONTINGENT")
        }.andReturn()

        assertThat(result.response.status).isEqualTo(403)
    }

    @Test
    fun getByInstitutionAndEmployee_leader_returnsEvaluation() {
        given(accessService.getId()).willReturn(99L)
        given(accessService.isLeader(5L)).willReturn(true)
        given(accessService.isAdmin()).willReturn(false)
        given(contingentEvaluationService.getEmployeeEvaluationByInstitutionIdAndEmployeeIdAndYear(5L, 10L, 2026, false))
            .willReturn(EmployeeContingentEvaluationResult.Success(detail))

        val result = mockMvc.get("/api/contingents/evaluations/institution/5/employee/10/2026").andReturn()

        assertThat(result.response.status).isEqualTo(200)
        assertThat(result.response.contentAsString).contains("\"expectedMinutesMonth\":720").contains("\"employeeId\":10")
    }

    @Test
    fun getByInstitutionAndEmployee_ownDataWithoutLeadership_returnsEvaluation() {
        given(accessService.getId()).willReturn(10L)
        given(accessService.isLeader(5L)).willReturn(false)
        given(accessService.isAdmin()).willReturn(false)
        given(contingentEvaluationService.getEmployeeEvaluationByInstitutionIdAndEmployeeIdAndYear(5L, 10L, 2026, false))
            .willReturn(EmployeeContingentEvaluationResult.Success(detail))

        val result = mockMvc.get("/api/contingents/evaluations/institution/5/employee/10/2026").andReturn()

        assertThat(result.response.status).isEqualTo(200)
    }

    @Test
    fun getByInstitutionAndEmployee_otherPersonWithoutLeadership_isForbiddenWithoutLoading() {
        given(accessService.getId()).willReturn(99L)
        given(accessService.isLeader(5L)).willReturn(false)

        val result = mockMvc.get("/api/contingents/evaluations/institution/5/employee/10/2026").andReturn()

        assertThat(result.response.status).isEqualTo(403)
        verify(contingentEvaluationService, never()).getEmployeeEvaluationByInstitutionIdAndEmployeeIdAndYear(any(), any(), any(), any(), any())
    }

    @Test
    fun getByInstitutionAndEmployee_withoutContingent_isNotFound() {
        given(accessService.isLeader(5L)).willReturn(true)
        given(accessService.isAdmin()).willReturn(true)
        given(contingentEvaluationService.getEmployeeEvaluationByInstitutionIdAndEmployeeIdAndYear(5L, 10L, 2026, true))
            .willReturn(EmployeeContingentEvaluationResult.NotFound)

        val result = mockMvc.get("/api/contingents/evaluations/institution/5/employee/10/2026").andReturn()

        assertThat(result.response.status).isEqualTo(404)
    }
}
