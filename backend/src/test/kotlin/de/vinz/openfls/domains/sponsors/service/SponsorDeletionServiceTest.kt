package de.vinz.openfls.domains.sponsors.service

import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanService
import de.vinz.openfls.domains.sponsors.dto.SponsorDeleteResult
import de.vinz.openfls.domains.sponsors.entity.Sponsor
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.mock
import org.mockito.kotlin.never
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever

class SponsorDeletionServiceTest {
    private val sponsorService: SponsorService = mock()
    private val assistancePlanService: AssistancePlanService = mock()
    private val deletionService = SponsorDeletionService(sponsorService, assistancePlanService)

    @Test
    fun delete_unknown_returnsNotFound() {
        whenever(sponsorService.getEntityById(3L)).thenReturn(null)

        assertThat(deletionService.delete(3L)).isEqualTo(SponsorDeleteResult.NotFound)
        verify(sponsorService, never()).delete(any())
    }

    @Test
    fun delete_withDependentData_returnsInUseAndDeletesNothing() {
        whenever(sponsorService.getEntityById(3L)).thenReturn(Sponsor())
        whenever(assistancePlanService.countAssistancePlansBySponsorId(3L)).thenReturn(2)

        assertThat(deletionService.delete(3L)).isEqualTo(SponsorDeleteResult.InUse(mapOf("assistance plans" to 2L)))
        verify(sponsorService, never()).delete(any())
    }

    @Test
    fun delete_withoutDependentData_deletes() {
        whenever(sponsorService.getEntityById(3L)).thenReturn(Sponsor())
        val success = mock<SponsorDeleteResult.Success>()
        whenever(sponsorService.delete(3L)).thenReturn(success)

        assertThat(deletionService.delete(3L)).isSameAs(success)
    }
}
