package de.vinz.openfls.domains.hourTypes.service

import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanService
import de.vinz.openfls.domains.goals.service.GoalService
import de.vinz.openfls.domains.hourCorridors.service.HourCorridorService
import de.vinz.openfls.domains.hourTypes.dto.HourTypeDeleteResult
import de.vinz.openfls.domains.services.service.ServiceService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class HourTypeDeletionService(
    private val hourTypeService: HourTypeService,
    private val serviceService: ServiceService,
    private val assistancePlanService: AssistancePlanService,
    private val goalService: GoalService,
    private val hourCorridorService: HourCorridorService
) {

    /** Löschen nur, solange kein Stundenkorridor, keine Leistung und keine Stundenvorgabe den Stundentyp nutzt. */
    @Transactional
    fun delete(id: Long): HourTypeDeleteResult {
        if (hourTypeService.getEntityById(id) == null) return HourTypeDeleteResult.NotFound
        val usages = mapOf(
            "services" to serviceService.countServicesByHourTypeId(id),
            "assistance plan hours" to assistancePlanService.countAssistancePlanHoursByHourTypeId(id),
            "goal hours" to goalService.countGoalHoursByHourTypeId(id),
            "hour corridors" to hourCorridorService.countHourCorridorsByHourTypeId(id)
        )
        if (usages.values.any { it > 0 }) return HourTypeDeleteResult.InUse(usages)
        return hourTypeService.delete(id)
    }
}
