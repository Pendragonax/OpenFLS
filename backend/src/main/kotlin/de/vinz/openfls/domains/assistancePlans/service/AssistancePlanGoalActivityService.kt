package de.vinz.openfls.domains.assistancePlans.service

import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanGoalActivityEntryResponse
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanGoalActivityResponse
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanGoalActivityResult
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanGoalEvaluationResponse
import de.vinz.openfls.domains.evaluations.service.EvaluationService
import de.vinz.openfls.domains.goals.service.GoalService
import de.vinz.openfls.domains.services.service.ServiceService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/**
 * Aktivität der Ziele eines Hilfeplans (Häufigkeit in Leistungen, letzte Evaluation) für die Planseite.
 * Leistungen zählen nur, soweit die Person sie sehen darf; Evaluationen erscheinen nur als Datum.
 */
@Service
class AssistancePlanGoalActivityService(
    private val assistancePlanService: AssistancePlanService,
    private val goalService: GoalService,
    private val evaluationService: EvaluationService,
    private val serviceService: ServiceService,
    private val clock: Clock
) {

    @Transactional(readOnly = true)
    fun getGoalActivityByAssistancePlanId(
        assistancePlanId: Long,
        employeeId: Long,
        readableInstitutionIds: List<Long>,
        isAdmin: Boolean
    ): AssistancePlanGoalActivityResult {
        if (assistancePlanService.getEntityById(assistancePlanId) == null) return AssistancePlanGoalActivityResult.NotFound
        val today = LocalDate.now(clock)
        val goals = goalService.getGoalsByAssistancePlanId(assistancePlanId)
        val usageByGoal = serviceService.getGoalUsageByAssistancePlanId(assistancePlanId, employeeId, readableInstitutionIds, isAdmin)
            .associateBy { it.goalId }
        val evaluationByGoal = evaluationService.getLatestEvaluationsByGoalIds(goals.map { it.id })

        return AssistancePlanGoalActivityResult.Success(
            AssistancePlanGoalActivityResponse(
                goals = goals.map { goal ->
                    val usage = usageByGoal[goal.id]
                    AssistancePlanGoalActivityEntryResponse(
                        id = goal.id,
                        serviceCount = usage?.serviceCount ?: 0,
                        lastServiceDate = usage?.lastStart?.toLocalDate(),
                        lastEvaluation = evaluationByGoal[goal.id]?.let {
                            AssistancePlanGoalEvaluationResponse(it.date, ChronoUnit.DAYS.between(it.date, today).coerceAtLeast(0))
                        }
                    )
                },
                serviceTotal = serviceService.countVisibleServicesByAssistancePlanId(assistancePlanId, employeeId, readableInstitutionIds, isAdmin)
            )
        )
    }
}
