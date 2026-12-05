package de.vinz.openfls.domains.clients.service

import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanEndWarning
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanHoursStatus
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanPhase
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanPreviewResponse
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanHourMode
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanPreviewService
import de.vinz.openfls.domains.clients.dto.ClientDetailResponse
import de.vinz.openfls.domains.clients.dto.ClientProjectionAvailability
import de.vinz.openfls.domains.clients.dto.ClientProjectionPeriod
import de.vinz.openfls.domains.clients.dto.ClientProjectionResult
import de.vinz.openfls.domains.institutions.dto.InstitutionResponse
import de.vinz.openfls.domains.permissions.service.AccessService
import de.vinz.openfls.domains.services.dto.ClientServiceMinutesDto
import de.vinz.openfls.domains.services.service.ServiceService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.mockito.kotlin.mock
import org.mockito.kotlin.verify
import org.mockito.kotlin.never
import org.mockito.kotlin.any
import org.mockito.kotlin.whenever
import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

class ClientProjectionServiceTest {

    private val clock: Clock = Clock.fixed(Instant.parse("2026-03-10T08:00:00Z"), ZoneId.of("UTC"))
    private val clientService: ClientService = mock()
    private val accessService: AccessService = mock()
    private val previewService: AssistancePlanPreviewService = mock()
    private val serviceService: ServiceService = mock()

    private val service = ClientProjectionService(clientService, accessService, previewService, serviceService, clock)

    @BeforeEach
    fun setUp() {
        whenever(accessService.getId()).thenReturn(7L)
        whenever(accessService.getReadRightsInstitutionIds()).thenReturn(listOf(5L))
        whenever(clientService.getById(1L, true, emptyList())).thenReturn(
            ClientDetailResponse(1, "Max", "Mustermann", "", "", false, InstitutionResponse(5, "Inst"), 0, "")
        )
    }

    @Test
    fun getProjection_unknownClient_returnsNotFound() {
        assertThat(service.getProjection(99L, ClientProjectionPeriod.PLAN)).isEqualTo(ClientProjectionResult.NotFound)
    }

    @Test
    fun getProjection_withoutReadRight_returnsForbiddenAndLoadsNothing() {
        whenever(accessService.getReadRightsInstitutionIds()).thenReturn(emptyList())

        assertThat(service.getProjection(1L, ClientProjectionPeriod.PLAN)).isEqualTo(ClientProjectionResult.Forbidden)
        verify(previewService, never()).getPreviewsByClientIdAndEmployeeId(any(), any(), any())
    }

    @Test
    fun getProjection_noRunningPlan_isUnavailable() {
        whenever(previewService.getPreviewsByClientIdAndEmployeeId(1L, 7L, false)).thenReturn(emptyList())

        val response = (service.getProjection(1L, ClientProjectionPeriod.PLAN) as ClientProjectionResult.Success).response

        assertThat(response.availability).isEqualTo(ClientProjectionAvailability.NO_RUNNING_PLAN)
        assertThat(response.points).isEmpty()
    }

    @Test
    fun getProjection_planStartsToday_hasTooLittleData() {
        givenPlan(start = LocalDate.of(2026, 3, 10), end = LocalDate.of(2026, 6, 30))

        val response = (service.getProjection(1L, ClientProjectionPeriod.PLAN) as ClientProjectionResult.Success).response

        assertThat(response.availability).isEqualTo(ClientProjectionAvailability.TOO_LITTLE_DATA)
    }

    @Test
    fun getProjection_runningExactPlan_projectsWithWeeklyHoursFromPlan() {
        givenPlan(start = LocalDate.of(2026, 2, 2), end = LocalDate.of(2026, 3, 29))
        whenever(serviceService.getMinutesByAssistancePlanIdAndPeriod(1L, LocalDate.of(2026, 2, 2), LocalDate.of(2026, 3, 10)))
            .thenReturn((0..4).map { ClientServiceMinutesDto(LocalDate.of(2026, 2, 2).plusWeeks(it.toLong()).atTime(9, 0), 300) })

        val response = (service.getProjection(1L, ClientProjectionPeriod.PLAN) as ClientProjectionResult.Success).response

        assertThat(response.availability).isEqualTo(ClientProjectionAvailability.AVAILABLE)
        assertThat(response.sollEndFromMinutes).isEqualTo(4800) // 10 h pro Woche
        assertThat(response.longTerm!!.paceWeeklyMinutes).isEqualTo(300)
        assertThat(response.hourMode).isEqualTo(AssistancePlanHourMode.EXACT)
    }

    @Test
    fun getProjection_yearPeriod_cutsRangeAtYearBounds() {
        givenPlan(start = LocalDate.of(2025, 6, 2), end = LocalDate.of(2027, 6, 30))
        whenever(serviceService.getMinutesByAssistancePlanIdAndPeriod(1L, LocalDate.of(2026, 1, 1), LocalDate.of(2026, 3, 10)))
            .thenReturn(listOf(ClientServiceMinutesDto(LocalDate.of(2026, 2, 3).atTime(9, 0), 120)))

        val response = (service.getProjection(1L, ClientProjectionPeriod.YEAR) as ClientProjectionResult.Success).response

        assertThat(response.rangeStart).isEqualTo(LocalDate.of(2026, 1, 1))
        assertThat(response.rangeEnd).isEqualTo(LocalDate.of(2026, 12, 31))
    }

    private fun givenPlan(start: LocalDate, end: LocalDate) {
        whenever(previewService.getPreviewsByClientIdAndEmployeeId(1L, 7L, false)).thenReturn(listOf(plan(start, end)))
    }

    private fun plan(start: LocalDate, end: LocalDate) = AssistancePlanPreviewResponse(
        id = 1, clientId = 1, institutionId = 5, sponsorId = 9, clientFirstname = "Max", clientLastname = "Mustermann",
        clientArchived = false, institutionName = "Inst", sponsorName = "Sponsor", start = start, end = end,
        isActive = true, phase = AssistancePlanPhase.ACTIVE, daysUntilStart = null, daysUntilEnd = 10,
        endWarning = AssistancePlanEndWarning.NONE, isFavorite = false, hasIllegalHours = false,
        hourMode = AssistancePlanHourMode.EXACT, approvedHoursFrom = 0.0, approvedHoursTo = 0.0, approvedHoursPerWeek = 10.0,
        approvedHoursThisYearFrom = 0.0, approvedHoursThisYearTill = 0.0, approvedHoursThisYear = 100.0,
        executedHoursThisYear = 90.0, approvedHoursLeftThisYear = 10.0,
        approvedHoursThisAssistancePlanFrom = 0.0, approvedHoursThisAssistancePlanTill = 0.0,
        approvedHoursThisAssistancePlan = 50.0, executedHoursThisAssistancePlan = 45.0, approvedHoursLeftThisAssistancePlan = 5.0,
        hoursStatusThisYear = AssistancePlanHoursStatus.OK, hoursStatusThisAssistancePlan = AssistancePlanHoursStatus.OK
    )
}
