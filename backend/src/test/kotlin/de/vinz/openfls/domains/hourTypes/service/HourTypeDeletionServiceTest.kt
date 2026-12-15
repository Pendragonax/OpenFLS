package de.vinz.openfls.domains.hourTypes.service

import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanService
import de.vinz.openfls.domains.goals.service.GoalService
import de.vinz.openfls.domains.hourCorridors.service.HourCorridorService
import de.vinz.openfls.domains.hourTypes.dto.HourTypeDeleteResult
import de.vinz.openfls.domains.hourTypes.entity.HourType
import de.vinz.openfls.domains.services.service.ServiceService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.mock
import org.mockito.kotlin.never
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever

class HourTypeDeletionServiceTest {
    private val hourTypeService: HourTypeService = mock()
    private val serviceService: ServiceService = mock()
    private val assistancePlanService: AssistancePlanService = mock()
    private val goalService: GoalService = mock()
    private val hourCorridorService: HourCorridorService = mock()
    private val deletionService = HourTypeDeletionService(hourTypeService, serviceService, assistancePlanService, goalService, hourCorridorService)

    @Test
    fun delete_unknown_returnsNotFound() {
        whenever(hourTypeService.getEntityById(3L)).thenReturn(null)

        assertThat(deletionService.delete(3L)).isEqualTo(HourTypeDeleteResult.NotFound)
        verify(hourTypeService, never()).delete(any())
    }

    @Test
    fun delete_withDependentData_returnsInUseAndDeletesNothing() {
        whenever(hourTypeService.getEntityById(3L)).thenReturn(HourType())
        whenever(serviceService.countServicesByHourTypeId(3L)).thenReturn(7)
        whenever(assistancePlanService.countAssistancePlanHoursByHourTypeId(3L)).thenReturn(0)
        whenever(goalService.countGoalHoursByHourTypeId(3L)).thenReturn(0)
        whenever(hourCorridorService.countHourCorridorsByHourTypeId(3L)).thenReturn(1)

        assertThat(deletionService.delete(3L)).isEqualTo(HourTypeDeleteResult.InUse(mapOf("services" to 7L, "assistance plan hours" to 0L, "goal hours" to 0L, "hour corridors" to 1L)))
        verify(hourTypeService, never()).delete(any())
    }

    @Test
    fun delete_withoutDependentData_deletes() {
        whenever(hourTypeService.getEntityById(3L)).thenReturn(HourType())
        val success = mock<HourTypeDeleteResult.Success>()
        whenever(hourTypeService.delete(3L)).thenReturn(success)

        assertThat(deletionService.delete(3L)).isSameAs(success)
    }
}
