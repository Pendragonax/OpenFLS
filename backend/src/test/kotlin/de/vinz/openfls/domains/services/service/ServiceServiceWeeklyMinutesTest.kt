package de.vinz.openfls.domains.services.service

import de.vinz.openfls.domains.services.dto.ClientServiceMinutesDto
import de.vinz.openfls.domains.services.repository.ServiceRepository
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.eq
import org.mockito.kotlin.mock
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever
import java.time.LocalDate
import java.time.LocalDateTime

class ServiceServiceWeeklyMinutesTest {

    private val serviceRepository: ServiceRepository = mock()
    private val serviceService = ServiceService(
        serviceRepository, mock(), mock(), mock(), mock(), mock(), mock(), mock(), mock(), mock(), mock()
    )

    // Donnerstag, 10.12.2026: laufende Woche beginnt Montag, 07.12.
    private val today = LocalDate.of(2026, 12, 10)

    @Test
    fun getWeeklyMinutesByClientId_sumsPerMondayWeekAndFillsGapsWithZero() {
        whenever(serviceRepository.findMinutesByClientIdAndStartBetween(any(), any(), any(), any(), any(), any()))
            .thenReturn(
                listOf(
                    ClientServiceMinutesDto(LocalDateTime.of(2026, 11, 30, 9, 0), 60),
                    ClientServiceMinutesDto(LocalDateTime.of(2026, 12, 6, 23, 0), 30),
                    ClientServiceMinutesDto(LocalDateTime.of(2026, 11, 16, 9, 0), 90)
                )
            )

        val weeks = serviceService.getWeeklyMinutesByClientId(1L, 7L, listOf(5L), false, 4, today)

        assertThat(weeks.map { it.weekStart to it.minutes }).containsExactly(
            LocalDate.of(2026, 11, 9) to 0,
            LocalDate.of(2026, 11, 16) to 90,
            LocalDate.of(2026, 11, 23) to 0,
            LocalDate.of(2026, 11, 30) to 90
        )
        verify(serviceRepository).findMinutesByClientIdAndStartBetween(
            eq(1L), eq(7L), eq(listOf(5L)), eq(false),
            eq(LocalDate.of(2026, 11, 9).atStartOfDay()), eq(LocalDate.of(2026, 12, 7).atStartOfDay())
        )
    }

    @Test
    fun getWeeklyMinutesByInstitutionId_sumsPerMondayWeekAndFillsGapsWithZero() {
        whenever(serviceRepository.findMinutesByInstitutionIdAndStartBetween(any(), any(), any())).thenReturn(
            listOf(
                ClientServiceMinutesDto(LocalDateTime.of(2026, 11, 30, 9, 0), 60),
                ClientServiceMinutesDto(LocalDateTime.of(2026, 12, 6, 23, 0), 30)
            )
        )

        val weeks = serviceService.getWeeklyMinutesByInstitutionId(5L, 2, today)

        assertThat(weeks.map { it.weekStart to it.minutes }).containsExactly(
            LocalDate.of(2026, 11, 23) to 0,
            LocalDate.of(2026, 11, 30) to 90
        )
        verify(serviceRepository).findMinutesByInstitutionIdAndStartBetween(
            eq(5L), eq(LocalDate.of(2026, 11, 23).atStartOfDay()), eq(LocalDate.of(2026, 12, 7).atStartOfDay())
        )
    }

    @Test
    fun getWeeklyMinutesByClientId_withoutWeeksReturnsNothingAndSkipsTheQuery() {
        assertThat(serviceService.getWeeklyMinutesByClientId(1L, 7L, emptyList(), true, 0, today)).isEmpty()
        verify(serviceRepository, org.mockito.kotlin.never())
            .findMinutesByClientIdAndStartBetween(any(), any(), any(), any(), any(), any())
    }
}
