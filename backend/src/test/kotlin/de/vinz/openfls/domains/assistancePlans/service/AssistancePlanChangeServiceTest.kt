package de.vinz.openfls.domains.assistancePlans.service

import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanCreateRequest
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanCreateResult
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanDeleteResult
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanResponse
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanUpdateGoalRequest
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanUpdateRequest
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanUpdateResult
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanAuditAction
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanHourMode
import de.vinz.openfls.domains.evaluations.service.EvaluationService
import de.vinz.openfls.domains.goals.entity.Goal
import de.vinz.openfls.domains.services.service.ServiceService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.mockito.ArgumentCaptor
import org.mockito.Mock
import org.mockito.junit.jupiter.MockitoExtension
import org.mockito.kotlin.any
import org.mockito.kotlin.argumentCaptor
import org.mockito.kotlin.never
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever
import java.time.LocalDate

@ExtendWith(MockitoExtension::class)
class AssistancePlanChangeServiceTest {

    @Mock lateinit var assistancePlanService: AssistancePlanService
    @Mock lateinit var serviceService: ServiceService
    @Mock lateinit var evaluationService: EvaluationService
    @Mock lateinit var auditService: AssistancePlanAuditService

    private lateinit var service: AssistancePlanChangeService

    @BeforeEach
    fun setUp() {
        service = AssistancePlanChangeService(assistancePlanService, serviceService, evaluationService, auditService)
    }

    private fun response(id: Long = 5) = AssistancePlanResponse(id, LocalDate.of(2026, 1, 1), LocalDate.of(2026, 12, 31), 1, 2, "Nord", 3, AssistancePlanHourMode.EXACT, 0, false)

    private fun updateRequest(end: LocalDate = LocalDate.of(2026, 12, 31), goalIds: List<Long> = emptyList()) = AssistancePlanUpdateRequest().apply {
        id = 5
        start = LocalDate.of(2026, 1, 1)
        this.end = end
        goals = goalIds.map { goalId -> AssistancePlanUpdateGoalRequest().apply { id = goalId; title = "Ziel" } }
    }

    private fun planWithGoals(vararg goals: Goal) = AssistancePlan(id = 5, start = LocalDate.of(2026, 1, 1), end = LocalDate.of(2026, 12, 31)).apply { this.goals = goals.toMutableSet() }

    @Test
    fun create_endNotAfterStart_isRejectedWithoutSaving() {
        val request = AssistancePlanCreateRequest().apply { start = LocalDate.of(2026, 5, 1); end = LocalDate.of(2026, 5, 1) }

        assertThat(service.create(request)).isEqualTo(AssistancePlanCreateResult.InvalidPeriod)
        verify(assistancePlanService, never()).create(any())
    }

    @Test
    fun create_success_writesTheAuditLog() {
        val request = AssistancePlanCreateRequest().apply { start = LocalDate.of(2026, 1, 1); end = LocalDate.of(2026, 12, 31) }
        whenever(assistancePlanService.create(request)).thenReturn(AssistancePlanCreateResult.Success(response()))
        whenever(assistancePlanService.getEntityById(5)).thenReturn(planWithGoals())

        service.create(request)

        val entries = argumentCaptor<List<AuditEntry>>()
        verify(auditService).record(org.mockito.kotlin.eq(5L), entries.capture())
        assertThat(entries.firstValue.first().action).isEqualTo(AssistancePlanAuditAction.CREATE)
    }

    @Test
    fun update_endNotAfterStart_isRejected() {
        assertThat(service.update(5, updateRequest(end = LocalDate.of(2026, 1, 1)), isAdmin = true)).isEqualTo(AssistancePlanUpdateResult.InvalidPeriod)
    }

    @Test
    fun update_unknownPlan_isNotFound() {
        whenever(assistancePlanService.getEntityById(5)).thenReturn(null)

        assertThat(service.update(5, updateRequest(), isAdmin = true)).isEqualTo(AssistancePlanUpdateResult.NotFound)
    }

    @Test
    fun update_removingAGoalAsNonAdmin_isForbidden() {
        whenever(assistancePlanService.getEntityById(5)).thenReturn(planWithGoals(Goal(id = 7, title = "Kochen")))

        assertThat(service.update(5, updateRequest(goalIds = emptyList()), isAdmin = false)).isEqualTo(AssistancePlanUpdateResult.GoalRemovalForbidden)
        verify(assistancePlanService, never()).update(any(), any())
    }

    @Test
    fun update_removingAGoalWithServices_isBlockedEvenForAdmins() {
        whenever(assistancePlanService.getEntityById(5)).thenReturn(planWithGoals(Goal(id = 7, title = "Kochen")))
        whenever(serviceService.countServicesByGoalId(7)).thenReturn(4)
        whenever(evaluationService.countEvaluationsByGoalId(7)).thenReturn(0)

        assertThat(service.update(5, updateRequest(goalIds = emptyList()), isAdmin = true)).isEqualTo(AssistancePlanUpdateResult.GoalInUse("Kochen", 4, 0))
        verify(assistancePlanService, never()).update(any(), any())
    }

    @Test
    fun update_removingAGoalWithEvaluations_isBlocked() {
        whenever(assistancePlanService.getEntityById(5)).thenReturn(planWithGoals(Goal(id = 7, title = "Kochen")))
        whenever(serviceService.countServicesByGoalId(7)).thenReturn(0)
        whenever(evaluationService.countEvaluationsByGoalId(7)).thenReturn(2)

        assertThat(service.update(5, updateRequest(), isAdmin = true)).isEqualTo(AssistancePlanUpdateResult.GoalInUse("Kochen", 0, 2))
    }

    @Test
    fun update_servicesOutsideTheNewPeriod_areBlocked() {
        whenever(assistancePlanService.getEntityById(5)).thenReturn(planWithGoals())
        whenever(serviceService.countServicesByAssistancePlanIdOutsidePeriod(5, LocalDate.of(2026, 1, 1), LocalDate.of(2026, 6, 30))).thenReturn(3)

        assertThat(service.update(5, updateRequest(end = LocalDate.of(2026, 6, 30)), isAdmin = false)).isEqualTo(AssistancePlanUpdateResult.ServicesOutsidePeriod(3))
        verify(assistancePlanService, never()).update(any(), any())
    }

    @Test
    fun update_adminRemovesAnUnusedGoal_savesAndLogsTheRemoval() {
        val plan = planWithGoals(Goal(id = 7, title = "Kochen"))
        whenever(assistancePlanService.getEntityById(5)).thenReturn(plan)
        whenever(serviceService.countServicesByGoalId(7)).thenReturn(0)
        whenever(evaluationService.countEvaluationsByGoalId(7)).thenReturn(0)
        val request = updateRequest()
        whenever(assistancePlanService.update(5, request)).thenAnswer {
            plan.goals.clear()
            AssistancePlanUpdateResult.Success(response())
        }

        val result = service.update(5, request, isAdmin = true)

        assertThat(result).isInstanceOf(AssistancePlanUpdateResult.Success::class.java)
        val entries = argumentCaptor<List<AuditEntry>>()
        verify(auditService).record(org.mockito.kotlin.eq(5L), entries.capture())
        assertThat(entries.firstValue.map { it.action to it.subjectLabel }).containsExactly(AssistancePlanAuditAction.DELETE to "Kochen")
    }

    @Test
    fun update_whenSavingFails_writesNoAuditEntries() {
        whenever(assistancePlanService.getEntityById(5)).thenReturn(planWithGoals())
        val request = updateRequest()
        whenever(assistancePlanService.update(5, request)).thenReturn(AssistancePlanUpdateResult.HourModeChanged)

        service.update(5, request, isAdmin = false)

        verify(auditService, never()).record(any(), any())
    }

    @Test
    fun delete_success_isLogged() {
        whenever(assistancePlanService.getEntityById(5)).thenReturn(planWithGoals())
        whenever(assistancePlanService.delete(5)).thenReturn(AssistancePlanDeleteResult.Success(response()))

        service.delete(5)

        val entries = argumentCaptor<List<AuditEntry>>()
        verify(auditService).record(org.mockito.kotlin.eq(5L), entries.capture())
        assertThat(entries.firstValue.single().action).isEqualTo(AssistancePlanAuditAction.DELETE)
    }

    @Test
    fun delete_unknownPlan_isNotFound() {
        whenever(assistancePlanService.getEntityById(5)).thenReturn(null)

        assertThat(service.delete(5)).isEqualTo(AssistancePlanDeleteResult.NotFound)
    }

    @Test
    fun delete_planWithServicesOrEvaluations_isInUseAndNothingDeleted() {
        whenever(assistancePlanService.getEntityById(5)).thenReturn(planWithGoals())
        whenever(serviceService.countServicesByAssistancePlanId(5)).thenReturn(4)
        whenever(evaluationService.countEvaluationsByAssistancePlanId(5)).thenReturn(1)

        assertThat(service.delete(5)).isEqualTo(AssistancePlanDeleteResult.InUse(mapOf("services" to 4L, "evaluations" to 1L)))
        verify(assistancePlanService, never()).delete(any())
    }
}
