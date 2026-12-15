package de.vinz.openfls.domains.categories.service

import de.vinz.openfls.domains.categories.dto.CategoryTemplateDeleteResult
import de.vinz.openfls.domains.clients.service.ClientService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class CategoryTemplateDeletionService(
    private val categoryTemplateService: CategoryTemplateService,
    private val clientService: ClientService
) {

    /** Löschen nur, solange keine Klient:in die Vorlage nutzt. */
    @Transactional
    fun delete(id: Long): CategoryTemplateDeleteResult {
        if (categoryTemplateService.getEntityById(id) == null) return CategoryTemplateDeleteResult.NotFound
        val usages = mapOf("clients" to clientService.countClientsByCategoryTemplateId(id))
        if (usages.values.any { it > 0 }) return CategoryTemplateDeleteResult.InUse(usages)
        return categoryTemplateService.delete(id)
    }
}
