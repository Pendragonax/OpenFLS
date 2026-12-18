package de.vinz.openfls.domains.goalTimeEvaluations.service

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanHour
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanHourMode
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanService
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodGranularity
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodsResponse
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodsResult
import de.vinz.openfls.domains.goals.entity.Goal
import de.vinz.openfls.domains.hourTypes.entity.HourType
import de.vinz.openfls.domains.services.entity.Service
import de.vinz.openfls.domains.services.service.ServiceService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.mock
import de.vinz.openfls.domains.permissions.service.AccessService
import de.vinz.openfls.domains.institutions.entity.Institution
import org.mockito.kotlin.whenever
import java.time.LocalDate
import java.time.LocalDateTime

class GoalTimePeriodEvaluationServiceTest {

    private val serviceService: ServiceService = mock()
    private val assistancePlanService: AssistancePlanService = mock()
    private val accessService: AccessService = mock()
    private lateinit var service: GoalTimePeriodEvaluationService

    private val hourType = HourType(id = 7, title = "FL", price = 5.0)
    private lateinit var plan: AssistancePlan
    private lateinit var goal: Goal

    @BeforeEach
    fun setUp() {
        service = GoalTimePeriodEvaluationService(serviceService, assistancePlanService, GoalTimeEvaluationAccess(accessService))
        whenever(accessService.isAdmin()).thenReturn(true)
        plan = AssistancePlan(id = 1L, start = LocalDate.of(2026, 1, 1), end = LocalDate.of(2026, 12, 31), hourMode = AssistancePlanHourMode.EXACT)
        plan.hours.add(AssistancePlanHour(weeklyMinutes = 420, hourType = hourType, assistancePlan = plan))
        goal = Goal(id = 11L, title = "Ziel A", description = "A", assistancePlan = plan)
        goal.hours.add(de.vinz.openfls.domains.goals.entity.GoalHour(weeklyMinutes = 210, hourType = hourType, goal = goal))
        plan.goals.add(goal)
        whenever(assistancePlanService.getEntityById(1L)).thenReturn(plan)
    }

    private fun serviceAt(date: String, minutes: Int): Service {
        val s = Service(start = LocalDateTime.parse("${date}T10:00:00"), minutes = minutes, hourType = hourType, assistancePlan = plan)
        s.goals.add(goal)
        return s
    }

    private fun load(granularity: GoalTimePeriodGranularity, services: List<Service> = emptyList()): GoalTimePeriodsResponse {
        whenever(serviceService.getAllEntitiesByAssistancePlanIdAndStartBetween(any(), any(), any())).thenReturn(services)
        return (service.getByAssistancePlanIdAndHourTypeIdAndYear(1L, hourType.id, 2026, granularity) as GoalTimePeriodsResult.Success).response
    }

    private val services get() = listOf(
        serviceAt("2026-01-05", 60), serviceAt("2026-02-10", 30), serviceAt("2026-03-31", 90), serviceAt("2026-04-01", 45), serviceAt("2026-12-31", 15)
    )

    @Test
    fun quarterAndWeekExecutedSumsEqualMonthSums() {
        val month = load(GoalTimePeriodGranularity.MONTH, services).plan[0].executedMinutes
        val quarter = load(GoalTimePeriodGranularity.QUARTER, services).plan[0].executedMinutes
        val week = load(GoalTimePeriodGranularity.WEEK, services).plan[0].executedMinutes

        assertThat(month).hasSize(12)
        assertThat(quarter).containsExactly(180, 45, 0, 15)
        assertThat(week.sum()).isEqualTo(month.sum()).isEqualTo(240)
    }

    @Test
    fun summedExecutedRunsFromPlanStart() {
        val quarter = load(GoalTimePeriodGranularity.QUARTER, services).plan[0].summedExecutedMinutes

        assertThat(quarter).containsExactly(180, 225, 225, 240)
    }

    @Test
    fun fullWeekApprovesTheWeeklyMinutesAndGoalsFollowTheirOwnHours() {
        val result = load(GoalTimePeriodGranularity.WEEK)

        // KW 2 (05.–11.01.) liegt komplett im Plan
        val index = result.periods.indexOfFirst { it.from == LocalDate.of(2026, 1, 5) }
        assertThat(result.plan[0].approvedMinutes[index]).isEqualTo(420)
        assertThat(result.goals[0].approvedMinutes[index]).isEqualTo(210)
        assertThat(result.plan[0].leftMinutes[index]).isEqualTo(420)
    }

    @Test
    fun weeksCoverIsoYearAndOnlyThoseTouchingThePlan() {
        val all = load(GoalTimePeriodGranularity.WEEK).periods
        assertThat(all).hasSize(53)
        assertThat(all.first().from).isEqualTo(LocalDate.of(2025, 12, 29))
        assertThat(all.last().till).isEqualTo(LocalDate.of(2027, 1, 3))

        plan.start = LocalDate.of(2026, 3, 11)
        plan.end = LocalDate.of(2026, 3, 20)
        val partial = load(GoalTimePeriodGranularity.WEEK)
        assertThat(partial.periods.map { it.from }).containsExactly(LocalDate.of(2026, 3, 9), LocalDate.of(2026, 3, 16))
        // 11.–15.03. = 5 Tage, 16.–20.03. = 5 Tage
        assertThat(partial.plan[0].approvedMinutes).containsExactly(300, 300)
    }

    @Test
    fun approvedQuarterEqualsDaysTimesDailyMinutes() {
        val q1 = load(GoalTimePeriodGranularity.QUARTER).plan[0].approvedMinutes[0]

        assertThat(q1).isEqualTo(90 * 60)
    }

    @Test
    fun goalExecutedIsSplitAcrossTheServicesGoals() {
        val second = Goal(id = 12L, title = "Ziel B", description = "B", assistancePlan = plan)
        val shared = serviceAt("2026-01-05", 60).also { it.goals.add(second) }

        val result = load(GoalTimePeriodGranularity.QUARTER, listOf(shared))

        assertThat(result.plan[0].executedMinutes[0]).isEqualTo(60)
        assertThat(result.goals.single { it.title == "Ziel A" }.executedMinutes[0]).isEqualTo(30)
    }

    @Test
    fun unknownPlanAndMissingHourTypeAreReported() {
        whenever(assistancePlanService.getEntityById(99L)).thenReturn(null)

        assertThat(service.getByAssistancePlanIdAndHourTypeIdAndYear(99L, 7, 2026, GoalTimePeriodGranularity.MONTH))
            .isEqualTo(GoalTimePeriodsResult.AssistancePlanNotFound)
        assertThat(service.getByAssistancePlanIdAndHourTypeIdAndYear(1L, 999, 2026, GoalTimePeriodGranularity.MONTH))
            .isEqualTo(GoalTimePeriodsResult.NoGoalFoundForHourType)
    }

    @Test
    fun accessIsLimitedToAdminsLeadersAndReaders() {
        whenever(accessService.isAdmin()).thenReturn(false)
        plan.institution = Institution(id = 10, name = "Nord")
        fun result() = service.getByAssistancePlanIdAndHourTypeIdAndYear(1L, hourType.id, 2026, GoalTimePeriodGranularity.MONTH)
        whenever(serviceService.getAllEntitiesByAssistancePlanIdAndStartBetween(any(), any(), any())).thenReturn(emptyList())

        assertThat(result()).isEqualTo(GoalTimePeriodsResult.Forbidden)

        whenever(accessService.canReadEntries(10L)).thenReturn(true)
        assertThat(result()).isInstanceOf(GoalTimePeriodsResult.Success::class.java)

        whenever(accessService.canReadEntries(10L)).thenReturn(false)
        whenever(accessService.isLeader(10L)).thenReturn(true)
        assertThat(result()).isInstanceOf(GoalTimePeriodsResult.Success::class.java)

        plan.institution = null
        assertThat(result()).isEqualTo(GoalTimePeriodsResult.Forbidden)
    }

    @Test
    fun planWithHoursOnlyAtGoalsIsTheSumOfItsGoals() {
        plan.hours.clear()
        val second = Goal(id = 12L, title = "Ziel B", description = "B", assistancePlan = plan)
        second.hours.add(de.vinz.openfls.domains.goals.entity.GoalHour(weeklyMinutes = 105, hourType = hourType, goal = second))
        plan.goals.add(second)
        val onlyA = serviceAt("2026-01-05", 60)
        val onlyB = serviceAt("2026-01-06", 30).also { it.goals.clear(); it.goals.add(second) }

        val result = load(GoalTimePeriodGranularity.QUARTER, listOf(onlyA, onlyB))

        assertThat(result.plan.single().approvedMinutes[0]).isEqualTo(result.goals.sumOf { it.approvedMinutes[0] }).isEqualTo(4050)
        assertThat(result.plan.single().executedMinutes[0]).isEqualTo(90)
        assertThat(result.plan.single().leftMinutes[0]).isEqualTo(result.plan.single().approvedMinutes[0] - 90)
    }
}
