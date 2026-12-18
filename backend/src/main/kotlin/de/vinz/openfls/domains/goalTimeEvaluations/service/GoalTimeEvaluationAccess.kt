package de.vinz.openfls.domains.goalTimeEvaluations.service

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.permissions.service.AccessService
import org.springframework.stereotype.Component

/**
 * Leserecht auf die Stundenauswertung eines Hilfeplans: Admins, Leitungen des Bereichs des Plans und Mitarbeitende
 * mit Leserecht auf diesen Bereich. Ein Plan ohne Bereich ist nur für Admins lesbar.
 */
@Component
class GoalTimeEvaluationAccess(private val accessService: AccessService) {

    fun canRead(assistancePlan: AssistancePlan): Boolean {
        if (accessService.isAdmin()) return true
        val institutionId = assistancePlan.institution?.id ?: return false
        return accessService.isLeader(institutionId) || accessService.canReadEntries(institutionId)
    }
}
