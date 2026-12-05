package de.vinz.openfls.domains.goals.service

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanAuditAction
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanAuditService
import de.vinz.openfls.domains.assistancePlans.service.AuditEntry
import de.vinz.openfls.domains.evaluations.service.EvaluationService
import de.vinz.openfls.domains.goals.dto.GoalDeleteResult
import de.vinz.openfls.domains.goals.dto.GoalResponse
import de.vinz.openfls.domains.goals.dto.GoalUpdateRequest
import de.vinz.openfls.domains.goals.dto.GoalUpdateResult
import de.vinz.openfls.domains.goals.dto.GoalWithHoursResponse
import de.vinz.openfls.domains.goals.entity.Goal
import de.vinz.openfls.domains.services.service.ServiceService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.mockito.Mock
import org.mockito.junit.jupiter.MockitoExtension
import org.mockito.kotlin.any
import org.mockito.kotlin.argumentCaptor
import org.mockito.kotlin.eq
import org.mockito.kotlin.never
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever

@ExtendWith(MockitoExtension::class)
class GoalChangeServiceTest {

    @Mock lateinit var goalService: GoalService
    @Mock lateinit var serviceService: ServiceService
    @Mock lateinit var evaluationService: EvaluationService
    @Mock lateinit var auditService: AssistancePlanAuditService

    private lateinit var service: GoalChangeService

    @BeforeEach
    fun setUp() {
        service = GoalChangeService(goalService, serviceService, evaluationService, auditService)
    }

    private fun goal() = Goal(id = 7, title = "Kochen", assistancePlan = AssistancePlan(id = 5))

    @Test
    fun delete_unknownGoal_isNotFound() {
        whenever(goalService.getEntityById(7)).thenReturn(null)

        assertThat(service.delete(7)).isEqualTo(GoalDeleteResult.NotFound)
    }

    @Test
    fun delete_goalWithServices_isBlocked() {
        whenever(goalService.getEntityById(7)).thenReturn(goal())
        whenever(serviceService.countServicesByGoalId(7)).thenReturn(3)
        whenever(evaluationService.countEvaluationsByGoalId(7)).thenReturn(0)

        assertThat(service.delete(7)).isEqualTo(GoalDeleteResult.InUse(3, 0))
        verify(goalService, never()).delete(any())
    }

    @Test
    fun delete_goalWithEvaluations_isBlocked() {
        whenever(goalService.getEntityById(7)).thenReturn(goal())
        whenever(serviceService.countServicesByGoalId(7)).thenReturn(0)
        whenever(evaluationService.countEvaluationsByGoalId(7)).thenReturn(1)

        assertThat(service.delete(7)).isEqualTo(GoalDeleteResult.InUse(0, 1))
    }

    @Test
    fun delete_unusedGoal_isDeletedAndLogged() {
        whenever(goalService.getEntityById(7)).thenReturn(goal())
        whenever(serviceService.countServicesByGoalId(7)).thenReturn(0)
        whenever(evaluationService.countEvaluationsByGoalId(7)).thenReturn(0)
        whenever(goalService.delete(7)).thenReturn(GoalDeleteResult.Success(GoalResponse.from(goal())))

        service.delete(7)

        val entries = argumentCaptor<List<AuditEntry>>()
        verify(auditService).record(eq(5L), entries.capture())
        assertThat(entries.firstValue.single().action).isEqualTo(AssistancePlanAuditAction.DELETE)
        assertThat(entries.firstValue.single().subjectLabel).isEqualTo("Kochen")
    }

    @Test
    fun update_logsTheChangedTitle() {
        val entity = goal()
        val request = GoalUpdateRequest(id = 7, title = "Kochen lernen", description = "x", assistancePlanId = 5)
        whenever(goalService.getEntityById(7)).thenReturn(entity)
        whenever(goalService.update(request)).thenAnswer {
            entity.title = "Kochen lernen"
            GoalUpdateResult.Success(GoalWithHoursResponse.from(entity))
        }

        service.update(request)

        val entries = argumentCaptor<List<AuditEntry>>()
        verify(auditService).record(eq(5L), entries.capture())
        assertThat(entries.firstValue.single().field).isEqualTo("TITLE")
    }
}
