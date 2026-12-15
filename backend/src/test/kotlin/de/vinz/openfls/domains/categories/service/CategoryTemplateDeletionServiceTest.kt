package de.vinz.openfls.domains.categories.service

import de.vinz.openfls.domains.categories.dto.CategoryTemplateDeleteResult
import de.vinz.openfls.domains.categories.entity.CategoryTemplate
import de.vinz.openfls.domains.clients.service.ClientService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.mock
import org.mockito.kotlin.never
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever

class CategoryTemplateDeletionServiceTest {
    private val categoryTemplateService: CategoryTemplateService = mock()
    private val clientService: ClientService = mock()
    private val deletionService = CategoryTemplateDeletionService(categoryTemplateService, clientService)

    @Test
    fun delete_unknown_returnsNotFound() {
        whenever(categoryTemplateService.getEntityById(3L)).thenReturn(null)

        assertThat(deletionService.delete(3L)).isEqualTo(CategoryTemplateDeleteResult.NotFound)
        verify(categoryTemplateService, never()).delete(any())
    }

    @Test
    fun delete_withDependentData_returnsInUseAndDeletesNothing() {
        whenever(categoryTemplateService.getEntityById(3L)).thenReturn(CategoryTemplate())
        whenever(clientService.countClientsByCategoryTemplateId(3L)).thenReturn(4)

        assertThat(deletionService.delete(3L)).isEqualTo(CategoryTemplateDeleteResult.InUse(mapOf("clients" to 4L)))
        verify(categoryTemplateService, never()).delete(any())
    }

    @Test
    fun delete_withoutDependentData_deletes() {
        whenever(categoryTemplateService.getEntityById(3L)).thenReturn(CategoryTemplate())
        val success = mock<CategoryTemplateDeleteResult.Success>()
        whenever(categoryTemplateService.delete(3L)).thenReturn(success)

        assertThat(deletionService.delete(3L)).isSameAs(success)
    }
}
