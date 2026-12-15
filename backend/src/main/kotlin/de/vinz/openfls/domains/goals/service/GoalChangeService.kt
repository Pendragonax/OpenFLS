package de.vinz.openfls.domains.goals.service

import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanAuditDiff
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanAuditService
import de.vinz.openfls.domains.evaluations.service.EvaluationService
import de.vinz.openfls.domains.goals.dto.GoalCreateRequest
import de.vinz.openfls.domains.goals.dto.GoalCreateResult
import de.vinz.openfls.domains.goals.dto.GoalDeleteResult
import de.vinz.openfls.domains.goals.dto.GoalUpdateRequest
import de.vinz.openfls.domains.goals.dto.GoalUpdateResult
import de.vinz.openfls.domains.services.service.ServiceService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

/**
 * Schreibende Anwendungsfälle für einzelne Ziele mit Änderungshistorie. Ein Ziel mit Leistungen oder Evaluationen
 * wird nie gelöscht, auch nicht durch Admins. Das reine Speichern übernimmt [GoalService].
 */
@Service
class GoalChangeService(
    private val goalService: GoalService,
    private val serviceService: ServiceService,
    private val evaluationService: EvaluationService,
    private val auditService: AssistancePlanAuditService
) {

    @Transactional
    fun create(request: GoalCreateRequest): GoalCreateResult {
        val result = goalService.create(request)
        if (result is GoalCreateResult.Success) {
            goalService.getEntityById(result.response.id)?.let {
                auditService.record(request.assistancePlanId, AssistancePlanAuditDiff.goalCreated(AssistancePlanAuditDiff.snapshotOf(it)))
            }
        }
        return result
    }

    @Transactional
    fun update(request: GoalUpdateRequest): GoalUpdateResult {
        val before = goalService.getEntityById(request.id)?.let { AssistancePlanAuditDiff.snapshotOf(it) }
        val result = goalService.update(request)
        if (result is GoalUpdateResult.Success && before != null) {
            goalService.getEntityById(request.id)?.let {
                auditService.record(request.assistancePlanId, AssistancePlanAuditDiff.goalUpdated(before, AssistancePlanAuditDiff.snapshotOf(it)))
            }
        }
        return result
    }

    @Transactional
    fun delete(id: Long): GoalDeleteResult {
        val goal = goalService.getEntityById(id) ?: return GoalDeleteResult.NotFound
        val services = serviceService.countServicesByGoalId(id)
        val evaluations = evaluationService.countEvaluationsByGoalId(id)
        if (services > 0 || evaluations > 0) return GoalDeleteResult.InUse(services, evaluations)

        val planId = goal.assistancePlan?.id
        val before = AssistancePlanAuditDiff.snapshotOf(goal)
        val result = goalService.delete(id)
        if (result is GoalDeleteResult.Success && planId != null) auditService.record(planId, AssistancePlanAuditDiff.goalDeleted(before))
        return result
    }
}
