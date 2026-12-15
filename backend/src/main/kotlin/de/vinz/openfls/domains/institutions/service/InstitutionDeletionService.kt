package de.vinz.openfls.domains.institutions.service

import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanService
import de.vinz.openfls.domains.goals.service.GoalService
import de.vinz.openfls.domains.institutions.dto.InstitutionDeleteResult
import de.vinz.openfls.domains.services.service.ServiceService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class InstitutionDeletionService(
    private val institutionService: InstitutionService,
    private val assistancePlanService: AssistancePlanService,
    private val serviceService: ServiceService,
    private val goalService: GoalService
) {

    /** Löschen nur ohne Hilfepläne, Leistungen und Ziele; sonst bleibt der Bereich bestehen. */
    @Transactional
    fun delete(id: Long): InstitutionDeleteResult {
        if (institutionService.getEntityById(id) == null) return InstitutionDeleteResult.NotFound
        val usages = mapOf(
            "assistance plans" to assistancePlanService.countAssistancePlansByInstitutionId(id),
            "services" to serviceService.countServicesByInstitutionId(id),
            "goals" to goalService.countGoalsByInstitutionId(id)
        )
        if (usages.values.any { it > 0 }) return InstitutionDeleteResult.InUse(usages)
        return institutionService.delete(id)
    }
}
