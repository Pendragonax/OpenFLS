package de.vinz.openfls.domains.assistancePlans.service

import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanGoalActivityResult
import de.vinz.openfls.domains.evaluations.dto.GoalEvaluationDto
import de.vinz.openfls.domains.evaluations.service.EvaluationService
import de.vinz.openfls.domains.goals.dto.GoalDto
import de.vinz.openfls.domains.goals.service.GoalService
import de.vinz.openfls.domains.services.dto.ClientGoalUsageDto
import de.vinz.openfls.domains.services.service.ServiceService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.mock
import org.mockito.kotlin.whenever
import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneOffset

class AssistancePlanGoalActivityServiceTest {

    private val assistancePlanService: AssistancePlanService = mock()
    private val goalService: GoalService = mock()
    private val evaluationService: EvaluationService = mock()
    private val serviceService: ServiceService = mock()
    private val clock = Clock.fixed(Instant.parse("2026-03-11T10:00:00Z"), ZoneOffset.UTC)
    private val service = AssistancePlanGoalActivityService(assistancePlanService, goalService, evaluationService, serviceService, clock)

    private val readable = listOf(5L)

    @Test
    fun unknownPlan_returnsNotFound() {
        whenever(assistancePlanService.getEntityById(20L)).thenReturn(null)

        assertThat(service.getGoalActivityByAssistancePlanId(20L, 7L, readable, false)).isEqualTo(AssistancePlanGoalActivityResult.NotFound)
    }

    @Test
    fun goals_carryUsageAndLastEvaluationAsDateAndDays() {
        whenever(assistancePlanService.getEntityById(20L)).thenReturn(mock())
        whenever(goalService.getGoalsByAssistancePlanId(20L)).thenReturn(listOf(GoalDto(1, "Selten"), GoalDto(2, "Oft"), GoalDto(3, "Nie")))
        whenever(serviceService.getGoalUsageByAssistancePlanId(20L, 7L, readable, false)).thenReturn(
            listOf(
                ClientGoalUsageDto(1, 2, LocalDateTime.of(2026, 3, 1, 9, 0)),
                ClientGoalUsageDto(2, 9, LocalDateTime.of(2026, 3, 9, 9, 0))
            )
        )
        whenever(evaluationService.getLatestEvaluationsByGoalIds(listOf(1L, 2L, 3L))).thenReturn(mapOf(2L to GoalEvaluationDto(2, LocalDate.of(2026, 3, 1))))
        whenever(serviceService.countVisibleServicesByAssistancePlanId(20L, 7L, readable, false)).thenReturn(12)

        val result = (service.getGoalActivityByAssistancePlanId(20L, 7L, readable, false) as AssistancePlanGoalActivityResult.Success).response

        assertThat(result.serviceTotal).isEqualTo(12)
        assertThat(result.goals.map { it.id }).containsExactly(1L, 2L, 3L)
        val often = result.goals[1]
        assertThat(often.serviceCount).isEqualTo(9)
        assertThat(often.lastServiceDate).isEqualTo(LocalDate.of(2026, 3, 9))
        assertThat(often.lastEvaluation!!.date).isEqualTo(LocalDate.of(2026, 3, 1))
        assertThat(often.lastEvaluation!!.daysSince).isEqualTo(10)
        val never = result.goals[2]
        assertThat(never.serviceCount).isZero()
        assertThat(never.lastServiceDate).isNull()
        assertThat(never.lastEvaluation).isNull()
    }
}
