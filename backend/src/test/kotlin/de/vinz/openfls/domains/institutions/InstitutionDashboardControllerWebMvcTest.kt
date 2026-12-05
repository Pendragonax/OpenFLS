package de.vinz.openfls.domains.institutions

import de.vinz.openfls.common.web.PerformanceLoggingService
import de.vinz.openfls.domains.institutions.dto.InstitutionDashboardResponse
import de.vinz.openfls.domains.institutions.dto.InstitutionDashboardResult
import de.vinz.openfls.domains.institutions.dto.InstitutionPlanSummaryResponse
import de.vinz.openfls.domains.institutions.service.InstitutionDashboardService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.BDDMockito.given
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get

@WebMvcTest(InstitutionDashboardController::class)
@AutoConfigureMockMvc(addFilters = false)
class InstitutionDashboardControllerWebMvcTest {

    @Autowired
    lateinit var mockMvc: MockMvc

    @MockitoBean
    lateinit var institutionDashboardService: InstitutionDashboardService

    @MockitoBean
    lateinit var performanceLoggingService: PerformanceLoggingService

    @Test
    fun getDashboard_success_returnsTheDashboard() {
        given(institutionDashboardService.getDashboard(5L)).willReturn(InstitutionDashboardResult.Success(dashboard()))

        val result = mockMvc.get("/api/institution_dashboards/institution/5").andReturn()

        assertThat(result.response.status).isEqualTo(200)
        assertThat(result.response.contentAsString).contains("\"institutionName\":\"Betreutes Wohnen\"")
        assertThat(result.response.contentAsString).contains("\"documentationErrorCount\":2")
    }

    @Test
    fun getDashboard_notFound_returns404() {
        given(institutionDashboardService.getDashboard(404L)).willReturn(InstitutionDashboardResult.NotFound)

        assertThat(mockMvc.get("/api/institution_dashboards/institution/404").andReturn().response.status).isEqualTo(404)
    }

    @Test
    fun getDashboard_forbidden_returns403() {
        given(institutionDashboardService.getDashboard(5L)).willReturn(InstitutionDashboardResult.Forbidden)

        assertThat(mockMvc.get("/api/institution_dashboards/institution/5").andReturn().response.status).isEqualTo(403)
    }

    private fun dashboard() = InstitutionDashboardResponse(
        institutionId = 5, institutionName = "Betreutes Wohnen",
        planSummary = InstitutionPlanSummaryResponse(1, 0, 0, 1),
        attentionItems = emptyList(), documentationErrorCount = 2, year = 2026, month = 3,
        contingents = emptyList(), weeklyMinutes = emptyList(), approvedHoursPerWeek = 0.0,
        latestServices = emptyList(), teamActivity = emptyList()
    )
}
