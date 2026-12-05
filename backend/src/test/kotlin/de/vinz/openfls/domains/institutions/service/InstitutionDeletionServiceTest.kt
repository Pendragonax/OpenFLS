package de.vinz.openfls.domains.institutions.service

import de.vinz.openfls.domains.institutions.dto.InstitutionDeleteResult
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanService
import de.vinz.openfls.domains.goals.service.GoalService
import de.vinz.openfls.domains.institutions.entity.Institution
import de.vinz.openfls.domains.institutions.service.InstitutionService
import de.vinz.openfls.domains.services.service.ServiceService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.mock
import org.mockito.kotlin.never
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever

class InstitutionDeletionServiceTest {
    private val institutionService: InstitutionService = mock()
    private val assistancePlanService: AssistancePlanService = mock()
    private val serviceService: ServiceService = mock()
    private val goalService: GoalService = mock()
    private val deletionService = InstitutionDeletionService(institutionService, assistancePlanService, serviceService, goalService)

    @Test
    fun delete_unknown_returnsNotFound() {
        whenever(institutionService.getEntityById(3L)).thenReturn(null)

        assertThat(deletionService.delete(3L)).isEqualTo(InstitutionDeleteResult.NotFound)
        verify(institutionService, never()).delete(any())
    }

    @Test
    fun delete_withDependentData_returnsInUseAndDeletesNothing() {
        whenever(institutionService.getEntityById(3L)).thenReturn(Institution())
        whenever(assistancePlanService.countAssistancePlansByInstitutionId(3L)).thenReturn(2)
        whenever(serviceService.countServicesByInstitutionId(3L)).thenReturn(0)
        whenever(goalService.countGoalsByInstitutionId(3L)).thenReturn(1)

        assertThat(deletionService.delete(3L)).isEqualTo(InstitutionDeleteResult.InUse(mapOf("assistance plans" to 2L, "services" to 0L, "goals" to 1L)))
        verify(institutionService, never()).delete(any())
    }

    @Test
    fun delete_withoutDependentData_deletes() {
        whenever(institutionService.getEntityById(3L)).thenReturn(Institution())
        val success = mock<InstitutionDeleteResult.Success>()
        whenever(institutionService.delete(3L)).thenReturn(success)

        assertThat(deletionService.delete(3L)).isSameAs(success)
    }
}
