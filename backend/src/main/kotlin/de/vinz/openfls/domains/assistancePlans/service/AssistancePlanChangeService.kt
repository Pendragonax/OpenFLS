package de.vinz.openfls.domains.assistancePlans.service

import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanCreateRequest
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanCreateResult
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanDeleteResult
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanUpdateRequest
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanUpdateResult
import de.vinz.openfls.domains.evaluations.service.EvaluationService
import de.vinz.openfls.domains.services.service.ServiceService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

/**
 * Schreibende Anwendungsfälle des Hilfeplans mit den fachlichen Schutzregeln und der Änderungshistorie:
 * Zeitraum (Ende nach Beginn, keine Leistung außerhalb), Ziele nur durch Admins entfernen und nur ohne Leistungen
 * oder Evaluationen. Das reine Speichern übernimmt [AssistancePlanService].
 */
@Service
class AssistancePlanChangeService(
    private val assistancePlanService: AssistancePlanService,
    private val serviceService: ServiceService,
    private val evaluationService: EvaluationService,
    private val auditService: AssistancePlanAuditService
) {

    @Transactional
    fun create(request: AssistancePlanCreateRequest): AssistancePlanCreateResult {
        if (!request.end.isAfter(request.start)) return AssistancePlanCreateResult.InvalidPeriod

        val result = assistancePlanService.create(request)
        if (result is AssistancePlanCreateResult.Success) {
            val plan = assistancePlanService.getEntityById(result.response.id)
            if (plan != null) auditService.record(plan.id, AssistancePlanAuditDiff.created(AssistancePlanAuditDiff.snapshotOf(plan)))
        }
        return result
    }

    @Transactional
    fun update(id: Long, request: AssistancePlanUpdateRequest, isAdmin: Boolean): AssistancePlanUpdateResult {
        if (!request.end.isAfter(request.start)) return AssistancePlanUpdateResult.InvalidPeriod
        val plan = assistancePlanService.getEntityById(id) ?: return AssistancePlanUpdateResult.NotFound

        val keptGoalIds = request.goals.map { it.id }.toSet()
        val removedGoals = plan.goals.filter { it.id !in keptGoalIds }
        if (removedGoals.isNotEmpty() && !isAdmin) return AssistancePlanUpdateResult.GoalRemovalForbidden
        removedGoals.forEach { goal ->
            val services = serviceService.countServicesByGoalId(goal.id)
            val evaluations = evaluationService.countEvaluationsByGoalId(goal.id)
            if (services > 0 || evaluations > 0) return AssistancePlanUpdateResult.GoalInUse(goal.title, services, evaluations)
        }
        val outside = serviceService.countServicesByAssistancePlanIdOutsidePeriod(id, request.start, request.end)
        if (outside > 0) return AssistancePlanUpdateResult.ServicesOutsidePeriod(outside)

        val before = AssistancePlanAuditDiff.snapshotOf(plan)
        val result = assistancePlanService.update(id, request)
        if (result is AssistancePlanUpdateResult.Success) {
            val updated = assistancePlanService.getEntityById(id)
            if (updated != null) auditService.record(id, AssistancePlanAuditDiff.updated(before, AssistancePlanAuditDiff.snapshotOf(updated)))
        }
        return result
    }

    @Transactional
    fun delete(id: Long): AssistancePlanDeleteResult {
        val plan = assistancePlanService.getEntityById(id) ?: return AssistancePlanDeleteResult.NotFound
        val usages = mapOf(
            "services" to serviceService.countServicesByAssistancePlanId(id),
            "evaluations" to evaluationService.countEvaluationsByAssistancePlanId(id)
        )
        if (usages.values.any { it > 0 }) return AssistancePlanDeleteResult.InUse(usages)
        val before = AssistancePlanAuditDiff.snapshotOf(plan)
        val result = assistancePlanService.delete(id)
        if (result is AssistancePlanDeleteResult.Success) auditService.record(id, AssistancePlanAuditDiff.deleted(before))
        return result
    }
}
