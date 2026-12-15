package de.vinz.openfls.domains.institutions.service

import de.vinz.openfls.domains.documents.dto.CrisisPlanStatus
import de.vinz.openfls.domains.documents.dto.CrisisPlanStatusDto
import de.vinz.openfls.domains.documents.service.CrisisPlanStatusService
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanEndWarning
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanHoursStatus
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanPhase
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanPreviewListResult
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanPreviewResponse
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanSettingsResponse
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanHourMode
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanPreviewService
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanSettingsService
import de.vinz.openfls.domains.contingents.dto.ContingentEvaluationResponse
import de.vinz.openfls.domains.contingents.dto.ContingentExpectedMinutesDto
import de.vinz.openfls.domains.contingents.dto.EmployeeContingentEvaluationResponse
import de.vinz.openfls.domains.contingents.service.ContingentEvaluationService
import de.vinz.openfls.domains.institutions.dto.InstitutionAttentionReason
import de.vinz.openfls.domains.institutions.dto.InstitutionDashboardResponse
import de.vinz.openfls.domains.institutions.dto.InstitutionDashboardResult
import de.vinz.openfls.domains.institutions.dto.InstitutionWithPermissionsResponse
import de.vinz.openfls.domains.permissions.service.AccessService
import de.vinz.openfls.domains.services.dto.InstitutionClientLastServiceDto
import de.vinz.openfls.domains.services.dto.InstitutionEmployeeLastServiceDto
import de.vinz.openfls.domains.services.service.ServiceService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.mock
import org.mockito.kotlin.never
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever
import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId

class InstitutionDashboardServiceTest {

    private val today: LocalDate = LocalDate.of(2026, 3, 10)
    private val clock: Clock = Clock.fixed(Instant.parse("2026-03-10T08:00:00Z"), ZoneId.of("UTC"))

    private val institutionService: InstitutionService = mock()
    private val accessService: AccessService = mock()
    private val assistancePlanPreviewService: AssistancePlanPreviewService = mock()
    private val contingentEvaluationService: ContingentEvaluationService = mock()
    private val serviceService: ServiceService = mock()
    private val settingsService: AssistancePlanSettingsService = mock()
    private val crisisPlanStatusService: CrisisPlanStatusService = mock()

    private val dashboardService = InstitutionDashboardService(
        institutionService, accessService, assistancePlanPreviewService,
        contingentEvaluationService, serviceService, settingsService, crisisPlanStatusService, clock
    )

    @BeforeEach
    fun setUp() {
        whenever(crisisPlanStatusService.getStatusesByClientIds(any())).thenAnswer { invocation ->
            invocation.getArgument<Collection<Long>>(0).associateWith { CrisisPlanStatusDto(CrisisPlanStatus.CURRENT, null, 0) }
        }
        whenever(accessService.isLeader(5L)).thenReturn(true)
        whenever(institutionService.getWithPermissionsById(5L))
            .thenReturn(InstitutionWithPermissionsResponse(id = 5, name = "Betreutes Wohnen"))
        whenever(settingsService.get()).thenReturn(
            AssistancePlanSettingsResponse(
                endWarningDays = 30, endCriticalDays = 7,
                serviceStaleWarningDays = 14, serviceStaleCriticalDays = 28, weeklyOverviewWeeks = 12, crisisPlanReviewDays = 180
            )
        )
        whenever(contingentEvaluationService.generateContingentEvaluationFor(any(), any(), any()))
            .thenReturn(ContingentEvaluationResponse(5, emptyList()))
        whenever(contingentEvaluationService.getExpectedMinutesUntil(any(), any())).thenReturn(emptyList())
        whenever(serviceService.getLastServiceStartsByClientInstitutionId(5L)).thenReturn(emptyList())
        whenever(serviceService.getLastServiceStartsByInstitutionId(5L)).thenReturn(emptyList())
        whenever(serviceService.getLatestServicesByInstitutionId(any(), any())).thenReturn(emptyList())
        whenever(serviceService.getWeeklyMinutesByInstitutionId(any(), any(), any())).thenReturn(emptyList())
        whenever(serviceService.countServicesOutsideAssistancePlanPeriodByInstitutionId(5L)).thenReturn(0L)
    }

    @Test
    fun getDashboard_withoutLeadership_isForbiddenAndLoadsNothing() {
        whenever(accessService.isLeader(5L)).thenReturn(false)

        assertThat(dashboardService.getDashboard(5L)).isEqualTo(InstitutionDashboardResult.Forbidden)

        verify(assistancePlanPreviewService, never()).getPreviewsByInstitutionId(any())
        verify(contingentEvaluationService, never()).generateContingentEvaluationFor(any(), any(), any())
    }

    @Test
    fun getDashboard_unknownInstitution_returnsNotFound() {
        whenever(accessService.isLeader(404L)).thenReturn(true)
        whenever(institutionService.getWithPermissionsById(404L)).thenReturn(null)

        assertThat(dashboardService.getDashboard(404L)).isEqualTo(InstitutionDashboardResult.NotFound)
    }

    @Test
    fun getDashboard_sortsPlansIntoReasonsAndCountsThem() {
        givenPlans(
            plan(id = 1, clientId = 1, lastName = "Ende", daysUntilEnd = 5, endWarning = AssistancePlanEndWarning.CRITICAL),
            plan(id = 2, clientId = 2, lastName = "Still"),
            plan(id = 3, clientId = 3, lastName = "Stunden", hoursYear = AssistancePlanHoursStatus.OFF),
            plan(id = 4, clientId = 4, lastName = "Ordnung"),
            plan(id = 5, clientId = 5, lastName = "Archiv", archived = true, illegalHours = true),
            plan(id = 6, clientId = 6, lastName = "Vergangen", phase = AssistancePlanPhase.ENDED, illegalHours = true),
            plan(id = 7, clientId = 7, lastName = "Zukunft", phase = AssistancePlanPhase.UPCOMING, illegalHours = true)
        )
        whenever(serviceService.getLastServiceStartsByClientInstitutionId(5L)).thenReturn(
            listOf(
                InstitutionClientLastServiceDto(1, today.minusDays(1).atTime(9, 0)),
                InstitutionClientLastServiceDto(2, today.minusDays(30).atTime(9, 0)),
                InstitutionClientLastServiceDto(3, today.minusDays(2).atTime(9, 0)),
                InstitutionClientLastServiceDto(4, today.atTime(9, 0))
            )
        )

        val dashboard = dashboardOf(5L)

        assertThat(dashboard.planSummary.activeCount).isEqualTo(4)
        assertThat(dashboard.planSummary.endingCount).isEqualTo(1)
        assertThat(dashboard.planSummary.hoursOffCount).isEqualTo(1)
        assertThat(dashboard.planSummary.inOrderCount).isEqualTo(1)
        assertThat(dashboard.attentionItems.map { it.clientLastName }).containsExactly("Ende", "Still", "Stunden")
        assertThat(dashboard.attentionItems[0].reasons).containsExactly(InstitutionAttentionReason.PLAN_ENDING)
        assertThat(dashboard.attentionItems[0].critical).isTrue()
        assertThat(dashboard.attentionItems[0].daysUntilEnd).isEqualTo(5)
        assertThat(dashboard.attentionItems[1].reasons).containsExactly(InstitutionAttentionReason.SERVICE_STALE)
        assertThat(dashboard.attentionItems[1].daysSinceLastService).isEqualTo(30)
        assertThat(dashboard.attentionItems[1].critical).isTrue()
        assertThat(dashboard.attentionItems[2].reasons).containsExactly(InstitutionAttentionReason.HOURS_OFF)
        assertThat(dashboard.attentionItems[2].critical).isFalse()
    }

    @Test
    fun getDashboard_addsCrisisPlanReasonsWithoutMakingThemCritical() {
        givenPlans(
            plan(id = 1, clientId = 1, lastName = "Fehlt"),
            plan(id = 2, clientId = 2, lastName = "Faellig"),
            plan(id = 3, clientId = 3, lastName = "Aktuell")
        )
        whenever(crisisPlanStatusService.getStatusesByClientIds(any())).thenReturn(
            mapOf(
                1L to CrisisPlanStatusDto(CrisisPlanStatus.MISSING, null, 0),
                2L to CrisisPlanStatusDto(CrisisPlanStatus.REVIEW_DUE, today.minusDays(3), 3),
                3L to CrisisPlanStatusDto(CrisisPlanStatus.CURRENT, today.plusDays(90), 0)
            )
        )

        val dashboard = dashboardOf(5L)

        assertThat(dashboard.attentionItems.map { it.clientLastName }).containsExactly("Faellig", "Fehlt")
        assertThat(dashboard.attentionItems.single { it.clientLastName == "Fehlt" }.reasons)
            .containsExactly(InstitutionAttentionReason.CRISIS_PLAN_MISSING)
        assertThat(dashboard.attentionItems.single { it.clientLastName == "Faellig" }.reasons)
            .containsExactly(InstitutionAttentionReason.CRISIS_PLAN_REVIEW_DUE)
        assertThat(dashboard.attentionItems.none { it.critical }).isTrue()
    }

    @Test
    fun getDashboard_staleBetweenWarningAndCriticalDays_isWarningOnly() {
        givenPlans(plan(id = 1, clientId = 1, lastName = "Warnung"))
        whenever(serviceService.getLastServiceStartsByClientInstitutionId(5L))
            .thenReturn(listOf(InstitutionClientLastServiceDto(1, today.minusDays(20).atTime(9, 0))))

        val item = dashboardOf(5L).attentionItems.single()

        assertThat(item.reasons).containsExactly(InstitutionAttentionReason.SERVICE_STALE)
        assertThat(item.critical).isFalse()
    }

    @Test
    fun getDashboard_clientWithoutAnyService_isNotMarkedStale() {
        givenPlans(plan(id = 1, clientId = 1, lastName = "Neu"))

        val dashboard = dashboardOf(5L)

        assertThat(dashboard.attentionItems).isEmpty()
        assertThat(dashboard.planSummary.inOrderCount).isEqualTo(1)
    }

    @Test
    fun getDashboard_picksYearAndCurrentMonthFromTheContingentEvaluation() {
        givenPlans()
        whenever(contingentEvaluationService.getExpectedMinutesUntil(5L, today))
            .thenReturn(listOf(ContingentExpectedMinutesDto(employeeId = 8, monthMinutes = 300, yearMinutes = 4000)))
        whenever(contingentEvaluationService.generateContingentEvaluationFor(2026, 5L, false)).thenReturn(
            ContingentEvaluationResponse(
                5, listOf(
                    EmployeeContingentEvaluationResponse(
                        employeeId = 8, lastname = "Fach", firstname = "Frieda", archived = false,
                        contingentHours = (0..12).map { it * 10.0 },
                        executedHours = (0..12).map { it * 5.0 },
                        executedPercent = (0..12).map { it * 1.0 },
                        summedExecutedPercent = List(13) { 0.0 },
                        missingHours = (0..12).map { it * 2.0 },
                        absenceDays = (0..12).map { if (it == 0) 17 else it }
                    )
                )
            )
        )

        val row = dashboardOf(5L).contingents.single()

        assertThat(row.employeeId).isEqualTo(8)
        assertThat(row.contingentHoursYear).isEqualTo(0.0)
        assertThat(row.contingentHoursMonth).isEqualTo(30.0)
        assertThat(row.executedHoursMonth).isEqualTo(15.0)
        assertThat(row.missingHoursMonth).isEqualTo(6.0)
        assertThat(row.executedPercentMonth).isEqualTo(3.0)
        assertThat(row.absenceDaysMonth).isEqualTo(3)
        assertThat(row.absenceDaysYear).isEqualTo(17)
        assertThat(row.expectedMinutesMonth).isEqualTo(300)
        assertThat(row.expectedMinutesYear).isEqualTo(4000)
    }

    @Test
    fun getDashboard_sumsApprovedWeeklyHoursOfRunningPlansOnly() {
        givenPlans(
            plan(id = 1, clientId = 1, lastName = "A", perWeek = 2.3),
            plan(id = 2, clientId = 2, lastName = "B", perWeek = 1.45),
            plan(id = 3, clientId = 3, lastName = "C", perWeek = 9.0, phase = AssistancePlanPhase.ENDED)
        )

        assertThat(dashboardOf(5L).approvedHoursPerWeek).isEqualTo(4.15)
    }

    @Test
    fun getDashboard_carriesTeamActivityAndDocumentationErrors() {
        givenPlans()
        whenever(serviceService.getLastServiceStartsByInstitutionId(5L))
            .thenReturn(listOf(InstitutionEmployeeLastServiceDto(8, LocalDateTime.of(2026, 3, 9, 9, 0))))
        whenever(serviceService.countServicesOutsideAssistancePlanPeriodByInstitutionId(5L)).thenReturn(3L)

        val dashboard = dashboardOf(5L)

        assertThat(dashboard.teamActivity.single().lastServiceDate).isEqualTo(LocalDate.of(2026, 3, 9))
        assertThat(dashboard.documentationErrorCount).isEqualTo(3)
        assertThat(dashboard.institutionName).isEqualTo("Betreutes Wohnen")
        assertThat(dashboard.year).isEqualTo(2026)
        assertThat(dashboard.month).isEqualTo(3)
    }

    private fun dashboardOf(institutionId: Long): InstitutionDashboardResponse =
        (dashboardService.getDashboard(institutionId) as InstitutionDashboardResult.Success).response

    private fun givenPlans(vararg plans: AssistancePlanPreviewResponse) {
        whenever(assistancePlanPreviewService.getPreviewsByInstitutionId(5L))
            .thenReturn(AssistancePlanPreviewListResult.Success(plans.toList()))
    }

    private fun plan(
        id: Long,
        clientId: Long,
        lastName: String,
        phase: AssistancePlanPhase = AssistancePlanPhase.ACTIVE,
        archived: Boolean = false,
        daysUntilEnd: Long? = 100,
        endWarning: AssistancePlanEndWarning = AssistancePlanEndWarning.NONE,
        hoursYear: AssistancePlanHoursStatus = AssistancePlanHoursStatus.OK,
        illegalHours: Boolean = false,
        perWeek: Double = 10.0
    ) = AssistancePlanPreviewResponse(
        id = id, clientId = clientId, institutionId = 5, sponsorId = 9,
        clientFirstname = "Max", clientLastname = lastName, clientArchived = archived,
        institutionName = "Betreutes Wohnen", sponsorName = "Sponsor",
        start = today.minusDays(100), end = today.plusDays(100),
        isActive = phase == AssistancePlanPhase.ACTIVE, phase = phase,
        daysUntilStart = null, daysUntilEnd = daysUntilEnd, endWarning = endWarning,
        isFavorite = false, hasIllegalHours = illegalHours, hourMode = AssistancePlanHourMode.EXACT,
        approvedHoursFrom = 0.0, approvedHoursTo = 0.0, approvedHoursPerWeek = perWeek,
        approvedHoursThisYearFrom = 0.0, approvedHoursThisYearTill = 0.0, approvedHoursThisYear = 100.0,
        executedHoursThisYear = 90.0, approvedHoursLeftThisYear = 10.0,
        approvedHoursThisAssistancePlanFrom = 0.0, approvedHoursThisAssistancePlanTill = 0.0,
        approvedHoursThisAssistancePlan = 50.0, executedHoursThisAssistancePlan = 45.0,
        approvedHoursLeftThisAssistancePlan = 5.0,
        hoursStatusThisYear = hoursYear, hoursStatusThisAssistancePlan = AssistancePlanHoursStatus.OK
    )
}
