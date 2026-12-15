package de.vinz.openfls.domains.sponsors.service

import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanService
import de.vinz.openfls.domains.sponsors.dto.SponsorDeleteResult
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class SponsorDeletionService(
    private val sponsorService: SponsorService,
    private val assistancePlanService: AssistancePlanService
) {

    /** Löschen nur ohne Hilfepläne. */
    @Transactional
    fun delete(id: Long): SponsorDeleteResult {
        if (sponsorService.getEntityById(id) == null) return SponsorDeleteResult.NotFound
        val usages = mapOf("assistance plans" to assistancePlanService.countAssistancePlansBySponsorId(id))
        if (usages.values.any { it > 0 }) return SponsorDeleteResult.InUse(usages)
        return sponsorService.delete(id)
    }
}
