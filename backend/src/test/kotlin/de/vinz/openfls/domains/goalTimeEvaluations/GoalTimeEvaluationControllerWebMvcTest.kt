package de.vinz.openfls.domains.goalTimeEvaluations

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanHourMode
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationCsvMetric
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationCsvResult
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationCsvView
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationResult
import de.vinz.openfls.domains.goalTimeEvaluations.service.GoalTimeEvaluationExportService
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalsTimeEvaluationResponse
import de.vinz.openfls.domains.goalTimeEvaluations.service.GoalTimeEvaluationService
import de.vinz.openfls.domains.goalTimeEvaluations.service.GoalTimePeriodEvaluationService
import de.vinz.openfls.domains.goalTimeEvaluations.service.GoalTimePeriodsExportService
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodGranularity
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodsCsvResult
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodsResponse
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodsResult
import de.vinz.openfls.common.web.PerformanceLoggingService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.BDDMockito.given
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get

@WebMvcTest(GoalTimeEvaluationController::class)
@AutoConfigureMockMvc(addFilters = false)
class GoalTimeEvaluationControllerWebMvcTest {

    @Autowired
    lateinit var mockMvc: MockMvc

    @MockitoBean
    lateinit var goalTimeEvaluationService: GoalTimeEvaluationService

    @MockitoBean
    lateinit var goalTimeEvaluationExportService: GoalTimeEvaluationExportService

    @MockitoBean
    lateinit var goalTimePeriodEvaluationService: GoalTimePeriodEvaluationService

    @MockitoBean
    lateinit var goalTimePeriodsExportService: GoalTimePeriodsExportService

    @MockitoBean
    lateinit var performanceLoggingService: PerformanceLoggingService

    private fun emptyMonthlyHours(): List<Double> = List(12) { 0.0 }

    @Test
    fun getByAssistancePlanIdAndHourTypeIdAndYear_success_returnsOk() {
        // Given
        val response = GoalsTimeEvaluationResponse(
            assistancePlanId = 1L,
            hourMode = AssistancePlanHourMode.EXACT,
            executedHours = emptyMonthlyHours(),
            summedExecutedHours = emptyMonthlyHours(),
            approvedHours = emptyMonthlyHours(),
            summedApprovedHours = emptyMonthlyHours(),
            approvedHoursLeft = emptyMonthlyHours(),
            summedApprovedHoursLeft = emptyMonthlyHours(),
            goalTimeEvaluations = emptyList()
        )
        given(goalTimeEvaluationService.getByAssistancePlanIdAndHourTypeIdAndYear(1L, 2L, 2026))
            .willReturn(GoalTimeEvaluationResult.Success(response))

        // When
        val result = mockMvc.get("/api/goal_evaluation/1/2/2026").andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(200)
        assertThat(result.response.contentAsString).contains("\"assistancePlanId\":1")
    }

    @Test
    fun getByAssistancePlanIdAndHourTypeIdAndYear_unknownAssistancePlan_returnsNotFound() {
        // Given
        given(goalTimeEvaluationService.getByAssistancePlanIdAndHourTypeIdAndYear(99L, 2L, 2026))
            .willReturn(GoalTimeEvaluationResult.AssistancePlanNotFound)

        // When
        val result = mockMvc.get("/api/goal_evaluation/99/2/2026").andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(404)
    }

    @Test
    fun getByAssistancePlanIdAndHourTypeIdAndYear_noGoalForHourType_returnsBadRequest() {
        // Given
        given(goalTimeEvaluationService.getByAssistancePlanIdAndHourTypeIdAndYear(1L, 999L, 2026))
            .willReturn(GoalTimeEvaluationResult.NoGoalFoundForHourType)

        // When
        val result = mockMvc.get("/api/goal_evaluation/1/999/2026").andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(400)
    }

    @Test
    fun getCsv_success_returnsTheFile() {
        given(goalTimeEvaluationExportService.getCsv(1L, 2L, 2026, GoalTimeEvaluationCsvView.MONTH, GoalTimeEvaluationCsvMetric.ALL))
            .willReturn(GoalTimeEvaluationCsvResult.Success("hilfeplan_1_stunden_2026_monat_alle.csv", "Kennzahl;Name"))

        val response = mockMvc.get("/api/goal_evaluation/1/2/2026/csv?view=MONTH&metric=ALL").andReturn().response

        assertThat(response.status).isEqualTo(200)
        assertThat(response.contentAsString).isEqualTo("\uFEFFKennzahl;Name")
        assertThat(response.contentType).startsWith("text/csv")
        assertThat(response.getHeader("Content-Disposition")).contains("hilfeplan_1_stunden_2026_monat_alle.csv")
    }

    @Test
    fun getCsv_unknownAssistancePlan_returnsNotFound() {
        given(goalTimeEvaluationExportService.getCsv(99L, 2L, 2026, GoalTimeEvaluationCsvView.SUMMED, GoalTimeEvaluationCsvMetric.LEFT))
            .willReturn(GoalTimeEvaluationCsvResult.AssistancePlanNotFound)

        assertThat(mockMvc.get("/api/goal_evaluation/99/2/2026/csv?view=SUMMED&metric=LEFT").andReturn().response.status).isEqualTo(404)
    }

    @Test
    fun getCsv_noGoalForHourType_returnsBadRequest() {
        given(goalTimeEvaluationExportService.getCsv(1L, 999L, 2026, GoalTimeEvaluationCsvView.MONTH, GoalTimeEvaluationCsvMetric.EXECUTED))
            .willReturn(GoalTimeEvaluationCsvResult.NoGoalFoundForHourType)

        assertThat(mockMvc.get("/api/goal_evaluation/1/999/2026/csv?view=MONTH&metric=EXECUTED").andReturn().response.status).isEqualTo(400)
    }

    @Test
    fun getCsv_unknownMetric_returnsBadRequest() {
        assertThat(mockMvc.get("/api/goal_evaluation/1/2/2026/csv?view=MONTH&metric=FOO").andReturn().response.status).isEqualTo(400)
    }

    @Test
    fun getPeriods_success_returnsOk() {
        val response = GoalTimePeriodsResponse(1L, AssistancePlanHourMode.EXACT, GoalTimePeriodGranularity.QUARTER, emptyList(), emptyList(), emptyList())
        given(goalTimePeriodEvaluationService.getByAssistancePlanIdAndHourTypeIdAndYear(1L, 2L, 2026, GoalTimePeriodGranularity.QUARTER))
            .willReturn(GoalTimePeriodsResult.Success(response))

        val result = mockMvc.get("/api/goal_evaluation/1/2/2026/periods?granularity=QUARTER").andReturn().response

        assertThat(result.status).isEqualTo(200)
        assertThat(result.contentAsString).contains("\"granularity\":\"QUARTER\"")
    }

    @Test
    fun getPeriods_unknownPlanAndMissingGoal_mapToNotFoundAndBadRequest() {
        given(goalTimePeriodEvaluationService.getByAssistancePlanIdAndHourTypeIdAndYear(99L, 2L, 2026, GoalTimePeriodGranularity.WEEK))
            .willReturn(GoalTimePeriodsResult.AssistancePlanNotFound)
        given(goalTimePeriodEvaluationService.getByAssistancePlanIdAndHourTypeIdAndYear(1L, 999L, 2026, GoalTimePeriodGranularity.WEEK))
            .willReturn(GoalTimePeriodsResult.NoGoalFoundForHourType)

        assertThat(mockMvc.get("/api/goal_evaluation/99/2/2026/periods?granularity=WEEK").andReturn().response.status).isEqualTo(404)
        assertThat(mockMvc.get("/api/goal_evaluation/1/999/2026/periods?granularity=WEEK").andReturn().response.status).isEqualTo(400)
    }

    @Test
    fun getPeriods_unknownGranularity_returnsBadRequest() {
        assertThat(mockMvc.get("/api/goal_evaluation/1/2/2026/periods?granularity=DAY").andReturn().response.status).isEqualTo(400)
    }

    @Test
    fun getPeriodsCsv_success_returnsTheFile() {
        given(goalTimePeriodsExportService.getCsv(1L, 2L, 2026, GoalTimePeriodGranularity.WEEK, GoalTimeEvaluationCsvView.MONTH, GoalTimeEvaluationCsvMetric.ALL))
            .willReturn(GoalTimePeriodsCsvResult.Success("x_woche.csv", "Kennzahl;Name"))

        val response = mockMvc.get("/api/goal_evaluation/1/2/2026/periods/csv?granularity=WEEK&view=MONTH&metric=ALL").andReturn().response

        assertThat(response.status).isEqualTo(200)
        assertThat(response.contentAsString).isEqualTo("\uFEFFKennzahl;Name")
        assertThat(response.getHeader("Content-Disposition")).contains("x_woche.csv")
    }

    @Test
    fun forbidden_isMappedTo403ForReadAndPeriodsEndpoints() {
        given(goalTimeEvaluationService.getByAssistancePlanIdAndHourTypeIdAndYear(1L, 2L, 2026)).willReturn(GoalTimeEvaluationResult.Forbidden)
        given(goalTimePeriodEvaluationService.getByAssistancePlanIdAndHourTypeIdAndYear(1L, 2L, 2026, GoalTimePeriodGranularity.MONTH))
            .willReturn(GoalTimePeriodsResult.Forbidden)
        given(goalTimePeriodsExportService.getCsv(1L, 2L, 2026, GoalTimePeriodGranularity.MONTH, GoalTimeEvaluationCsvView.MONTH, GoalTimeEvaluationCsvMetric.ALL))
            .willReturn(GoalTimePeriodsCsvResult.Forbidden)
        given(goalTimeEvaluationExportService.getCsv(1L, 2L, 2026, GoalTimeEvaluationCsvView.MONTH, GoalTimeEvaluationCsvMetric.ALL))
            .willReturn(GoalTimeEvaluationCsvResult.Forbidden)

        assertThat(mockMvc.get("/api/goal_evaluation/1/2/2026").andReturn().response.status).isEqualTo(403)
        assertThat(mockMvc.get("/api/goal_evaluation/1/2/2026/periods?granularity=MONTH").andReturn().response.status).isEqualTo(403)
        assertThat(mockMvc.get("/api/goal_evaluation/1/2/2026/periods/csv?granularity=MONTH&view=MONTH&metric=ALL").andReturn().response.status).isEqualTo(403)
        assertThat(mockMvc.get("/api/goal_evaluation/1/2/2026/csv?view=MONTH&metric=ALL").andReturn().response.status).isEqualTo(403)
    }
}
