package de.vinz.openfls.domains.plannedServices

import de.vinz.openfls.common.audit.AuditActorService
import de.vinz.openfls.common.config.TimeConfiguration
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanService
import de.vinz.openfls.domains.categories.entity.CategoryTemplate
import de.vinz.openfls.domains.categories.repository.CategoryTemplateRepository
import de.vinz.openfls.domains.categories.service.CategoryTemplateService
import de.vinz.openfls.domains.clients.entity.Client
import de.vinz.openfls.domains.clients.repository.ClientRepository
import de.vinz.openfls.domains.employees.service.EmployeeAccessService
import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.goals.service.GoalService
import de.vinz.openfls.domains.hourTypes.entity.HourType
import de.vinz.openfls.domains.hourTypes.repository.HourTypeRepository
import de.vinz.openfls.domains.hourTypes.service.HourTypeService
import de.vinz.openfls.domains.institutions.entity.Institution
import de.vinz.openfls.domains.institutions.repository.InstitutionRepository
import de.vinz.openfls.domains.permissions.service.AccessService
import de.vinz.openfls.domains.assistancePlans.repository.AssistancePlanRepository
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCancelResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCreateRequest
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceReactivateResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceScopeResponse
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceUpdateRequest
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceUpdateResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCreateResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceGetResult
import de.vinz.openfls.domains.plannedServices.repository.PlannedServiceAuditLogRepository
import de.vinz.openfls.domains.plannedServices.repository.PlannedServiceRepository
import de.vinz.openfls.domains.plannedServices.service.PlannedServiceService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.mockito.kotlin.whenever
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest
import org.springframework.context.annotation.Import
import org.springframework.test.context.bean.override.mockito.MockitoBean
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalTime

@DataJpaTest
@Import(PlannedServiceService::class, AuditActorService::class, TimeConfiguration::class)
class PlannedServiceServiceDataJpaTest {

    @Autowired lateinit var service: PlannedServiceService
    @Autowired lateinit var plannedServiceRepository: PlannedServiceRepository
    @Autowired lateinit var auditLogRepository: PlannedServiceAuditLogRepository
    @Autowired lateinit var institutionRepository: InstitutionRepository
    @Autowired lateinit var clientRepository: ClientRepository
    @Autowired lateinit var categoryTemplateRepository: CategoryTemplateRepository
    @Autowired lateinit var assistancePlanRepository: AssistancePlanRepository
    @Autowired lateinit var hourTypeRepository: HourTypeRepository

    @MockitoBean lateinit var assistancePlanService: AssistancePlanService
    @MockitoBean lateinit var hourTypeService: HourTypeService
    @MockitoBean lateinit var employeeService: EmployeeService
    @MockitoBean lateinit var goalService: GoalService
    @MockitoBean lateinit var categoryTemplateService: CategoryTemplateService
    @MockitoBean lateinit var accessService: AccessService
    @MockitoBean lateinit var employeeAccessService: EmployeeAccessService

    private lateinit var institution: Institution
    private lateinit var client: Client
    private lateinit var plan: AssistancePlan

    @BeforeEach
    fun setUp() {
        institution = institutionRepository.save(Institution(name = "Inst", email = "a@b.c", phonenumber = "1"))
        val template = categoryTemplateRepository.save(CategoryTemplate(title = "T", description = "", withoutClient = false))
        client = clientRepository.save(Client(firstName = "Max", lastName = "Muster", categoryTemplate = template, institution = institution))
        plan = savePlan(LocalDate.of(2026, 1, 1), LocalDate.of(2026, 12, 31))
        whenever(accessService.canWriteEntries(institution.id!!)).thenReturn(true)
    }

    private fun savePlan(start: LocalDate, end: LocalDate): AssistancePlan {
        val saved = assistancePlanRepository.save(AssistancePlan(start = start, end = end, client = client, institution = institution))
        whenever(assistancePlanService.getEntityById(saved.id)).thenReturn(saved)
        return saved
    }

    private fun request(
        date: LocalDate = LocalDate.of(2026, 5, 4),
        from: LocalTime? = LocalTime.of(10, 0),
        to: LocalTime? = LocalTime.of(11, 0),
        planId: Long = plan.id,
        type: PlannedServiceRecurrenceType = PlannedServiceRecurrenceType.NONE,
        until: LocalDate? = null,
        weekdays: Set<DayOfWeek> = emptySet()
    ) = PlannedServiceCreateRequest(
        assistancePlanId = planId, date = date, startTime = from, endTime = to,
        recurrenceType = type, seriesUntil = until, weekdays = weekdays, title = "Termin"
    )

    @Test
    fun create_single_persistsOpenServiceAndAudit() {
        val result = service.create(request()) as PlannedServiceCreateResult.Success

        assertThat(result.response.plannedServices).hasSize(1)
        val saved = plannedServiceRepository.findById(result.response.plannedServices[0].id).get()
        assertThat(saved.status).isEqualTo(PlannedServiceStatus.OPEN)
        assertThat(saved.client?.id).isEqualTo(client.id)
        assertThat(saved.institution?.id).isEqualTo(institution.id)
        assertThat(auditLogRepository.findAll().toList()).hasSize(1)
        assertThat(auditLogRepository.findAll().first().action).isEqualTo(PlannedServiceAuditAction.CREATE)
    }

    @Test
    fun create_weeklySeries_createsOneServicePerWeekday() {
        val result = service.create(
            request(
                date = LocalDate.of(2026, 5, 4), type = PlannedServiceRecurrenceType.WEEKLY,
                until = LocalDate.of(2026, 5, 17), weekdays = setOf(DayOfWeek.MONDAY, DayOfWeek.THURSDAY)
            )
        ) as PlannedServiceCreateResult.Success

        assertThat(result.response.plannedServices.map { it.date }).containsExactly(
            LocalDate.of(2026, 5, 4), LocalDate.of(2026, 5, 7), LocalDate.of(2026, 5, 11), LocalDate.of(2026, 5, 14)
        )
        assertThat(result.response.plannedServices.map { it.seriesId }.distinct()).hasSize(1)
        assertThat(auditLogRepository.findAll().first().occurrenceCount).isEqualTo(4)
    }

    @Test
    fun create_overDaylightSavingChange_keepsLocalTime() {
        val result = service.create(
            request(date = LocalDate.of(2026, 3, 27), type = PlannedServiceRecurrenceType.DAILY, until = LocalDate.of(2026, 3, 31))
        ) as PlannedServiceCreateResult.Success

        assertThat(result.response.plannedServices.map { it.start!!.toLocalTime() }).containsOnly(LocalTime.of(10, 0))
    }

    @Test
    fun create_overlappingExisting_returnsConflictDatesAndPersistsNothing() {
        service.create(request(date = LocalDate.of(2026, 5, 6), from = LocalTime.of(10, 30), to = LocalTime.of(11, 30)))

        val result = service.create(
            request(date = LocalDate.of(2026, 5, 4), type = PlannedServiceRecurrenceType.DAILY, until = LocalDate.of(2026, 5, 8))
        )

        assertThat(result).isEqualTo(PlannedServiceCreateResult.Overlap(listOf(LocalDate.of(2026, 5, 6))))
        assertThat(plannedServiceRepository.count()).isEqualTo(1)
    }

    @Test
    fun create_withoutTime_persistsDateOnlyAndNeverConflicts() {
        service.create(request(date = LocalDate.of(2026, 5, 4)))

        val result = service.create(request(from = null, to = null)) as PlannedServiceCreateResult.Success

        val saved = plannedServiceRepository.findById(result.response.plannedServices[0].id).get()
        assertThat(saved.plannedDate).isEqualTo(LocalDate.of(2026, 5, 4))
        assertThat(saved.start).isNull()
        assertThat(saved.end).isNull()
        assertThat(result.response.plannedServices[0].date).isEqualTo(LocalDate.of(2026, 5, 4))
        assertThat(auditLogRepository.findAll().toList()).hasSize(2)
    }

    @Test
    fun create_withOnlyOneTime_isInvalid() {
        assertThat(service.create(request(from = LocalTime.of(9, 0), to = null))).isEqualTo(PlannedServiceCreateResult.InvalidTimeRange)
        assertThat(service.create(request(from = null, to = LocalTime.of(9, 0)))).isEqualTo(PlannedServiceCreateResult.InvalidTimeRange)
    }

    @Test
    fun update_addTimeToUntimedSeries_forWholeSeries() {
        val created = service.create(
            request(from = null, to = null, type = PlannedServiceRecurrenceType.DAILY, until = LocalDate.of(2026, 5, 6))
        ) as PlannedServiceCreateResult.Success

        val result = service.update(
            created.response.plannedServices[0].id,
            PlannedServiceUpdateRequest(
                scope = PlannedServiceScope.ALL, startTime = LocalTime.of(9, 0), endTime = LocalTime.of(10, 0),
                recurrenceType = PlannedServiceRecurrenceType.DAILY, seriesUntil = LocalDate.of(2026, 5, 6), title = "Termin"
            )
        ) as PlannedServiceUpdateResult.Success

        assertThat(result.response.plannedServices.map { it.start }).containsOnly(
            LocalDate.of(2026, 5, 4).atTime(9, 0), LocalDate.of(2026, 5, 5).atTime(9, 0), LocalDate.of(2026, 5, 6).atTime(9, 0)
        )
    }

    @Test
    fun create_touchingEnd_isNoOverlap() {
        service.create(request(from = LocalTime.of(9, 0), to = LocalTime.of(10, 0)))

        val result = service.create(request(from = LocalTime.of(10, 0), to = LocalTime.of(11, 0)))

        assertThat(result).isInstanceOf(PlannedServiceCreateResult.Success::class.java)
    }

    @Test
    fun create_overlapAcrossAssistancePlansOfSameClient_isConflict() {
        service.create(request())
        val otherPlan = savePlan(LocalDate.of(2026, 1, 1), LocalDate.of(2026, 12, 31))

        val result = service.create(request(planId = otherPlan.id, from = LocalTime.of(10, 30), to = LocalTime.of(12, 0)))

        assertThat(result).isEqualTo(PlannedServiceCreateResult.Overlap(listOf(LocalDate.of(2026, 5, 4))))
    }

    @Test
    fun create_overlapWithCancelledService_isAllowed() {
        val first = service.create(request()) as PlannedServiceCreateResult.Success
        val entity = plannedServiceRepository.findById(first.response.plannedServices[0].id).get()
        entity.status = PlannedServiceStatus.CANCELLED
        plannedServiceRepository.save(entity)

        val result = service.create(request())

        assertThat(result).isInstanceOf(PlannedServiceCreateResult.Success::class.java)
    }

    @Test
    fun create_withoutWriteRight_isForbidden() {
        whenever(accessService.canWriteEntries(institution.id!!)).thenReturn(false)

        assertThat(service.create(request())).isEqualTo(PlannedServiceCreateResult.Forbidden)
        assertThat(plannedServiceRepository.count()).isZero()
    }

    @Test
    fun create_unknownPlan_returnsAssistancePlanNotFound() {
        assertThat(service.create(request(planId = 9999))).isEqualTo(PlannedServiceCreateResult.AssistancePlanNotFound)
    }

    @Test
    fun create_archivedClient_returnsClientArchived() {
        client.archived = true
        clientRepository.save(client)

        assertThat(service.create(request())).isEqualTo(PlannedServiceCreateResult.ClientArchived)
    }

    @Test
    fun create_endBeforeStart_returnsInvalidTimeRange() {
        val result = service.create(request(from = LocalTime.of(11, 0), to = LocalTime.of(10, 0)))

        assertThat(result).isEqualTo(PlannedServiceCreateResult.InvalidTimeRange)
    }

    @Test
    fun create_outsideAssistancePlan_isRejected() {
        assertThat(service.create(request(date = LocalDate.of(2027, 1, 4)))).isEqualTo(PlannedServiceCreateResult.OutsideAssistancePlan)
        assertThat(
            service.create(request(type = PlannedServiceRecurrenceType.DAILY, until = LocalDate.of(2027, 1, 2)))
        ).isEqualTo(PlannedServiceCreateResult.OutsideAssistancePlan)
    }

    @Test
    fun create_seriesWithoutUntilOrUntilBeforeStart_isInvalidSeries() {
        assertThat(service.create(request(type = PlannedServiceRecurrenceType.DAILY)))
            .isEqualTo(PlannedServiceCreateResult.InvalidSeries)
        assertThat(service.create(request(type = PlannedServiceRecurrenceType.DAILY, until = LocalDate.of(2026, 5, 1))))
            .isEqualTo(PlannedServiceCreateResult.InvalidSeries)
    }

    @Test
    fun create_tooManyOccurrences_isRejected() {
        val longPlan = savePlan(LocalDate.of(2026, 1, 1), LocalDate.of(2030, 12, 31))

        val result = service.create(
            request(planId = longPlan.id, date = LocalDate.of(2026, 1, 1), type = PlannedServiceRecurrenceType.DAILY, until = LocalDate.of(2030, 12, 31))
        )

        assertThat(result).isEqualTo(PlannedServiceCreateResult.TooManyOccurrences(1000))
    }

    @Test
    fun create_hourTypeNotInPlan_isRejected() {
        val hourType = hourTypeRepository.save(HourType(title = "FLS", price = 1.0))
        whenever(hourTypeService.getEntityById(hourType.id)).thenReturn(hourType)

        val result = service.create(request().copy(hourTypeId = hourType.id))

        assertThat(result).isEqualTo(PlannedServiceCreateResult.HourTypeNotInAssistancePlan)
    }

    @Test
    fun create_hourTypeOnlyInGoalHours_isAccepted() {
        val hourType = hourTypeRepository.save(HourType(title = "QA", price = 1.0))
        whenever(hourTypeService.getEntityById(hourType.id)).thenReturn(hourType)
        plan.goals.add(de.vinz.openfls.domains.goals.entity.Goal(title = "Ziel", hours = mutableSetOf(de.vinz.openfls.domains.goals.entity.GoalHour(hourType = hourType))))

        val result = service.create(request().copy(hourTypeId = hourType.id))

        assertThat(result).isInstanceOf(PlannedServiceCreateResult.Success::class.java)
    }

    @Test
    fun create_assigneeWithoutWriteRight_isRejected() {
        val employee = de.vinz.openfls.domains.employees.entity.Employee(id = 7)
        whenever(employeeService.getEntityById(7)).thenReturn(employee)
        whenever(accessService.getWriteRightsInstitutionIds(7)).thenReturn(emptyList())

        val result = service.create(request().copy(assignedEmployeeId = 7))

        assertThat(result).isEqualTo(PlannedServiceCreateResult.EmployeeWithoutWriteRight)
    }

    @Test
    fun getById_returnsTermWithSeriesRule() {
        val created = service.create(
            request(
                date = LocalDate.of(2026, 5, 4), type = PlannedServiceRecurrenceType.WEEKLY,
                until = LocalDate.of(2026, 6, 1), weekdays = setOf(DayOfWeek.MONDAY, DayOfWeek.THURSDAY)
            ).copy(intervalCount = 2)
        ) as PlannedServiceCreateResult.Success

        val result = service.getById(created.response.plannedServices[0].id) as PlannedServiceGetResult.Success

        assertThat(result.response.series.recurrenceType).isEqualTo(PlannedServiceRecurrenceType.WEEKLY)
        assertThat(result.response.series.intervalCount).isEqualTo(2)
        assertThat(result.response.series.weekdays).containsExactly(DayOfWeek.MONDAY, DayOfWeek.THURSDAY)
        assertThat(result.response.series.seriesUntil).isEqualTo(LocalDate.of(2026, 6, 1))
        assertThat(result.response.plannedService.seriesId).isEqualTo(created.response.seriesId)
    }

    @Test
    fun getById_withoutWriteRight_isForbidden() {
        val created = service.create(request()) as PlannedServiceCreateResult.Success
        whenever(accessService.canWriteEntries(institution.id!!)).thenReturn(false)

        assertThat(service.getById(created.response.plannedServices[0].id)).isEqualTo(PlannedServiceGetResult.Forbidden)
        assertThat(service.getById(9999)).isEqualTo(PlannedServiceGetResult.NotFound)
    }

    // --- Serien: Absagen, Reaktivieren, Bearbeiten ---

    /** Fünf Montage 10:00–11:00: 04.05., 11.05., 18.05., 25.05., 01.06.2026. */
    private fun mondaySeries(): List<Long> {
        val result = service.create(
            request(
                date = LocalDate.of(2026, 5, 4), type = PlannedServiceRecurrenceType.WEEKLY,
                until = LocalDate.of(2026, 6, 1), weekdays = setOf(DayOfWeek.MONDAY)
            )
        ) as PlannedServiceCreateResult.Success
        return result.response.plannedServices.map { it.id }
    }

    private fun statusOf(id: Long) = plannedServiceRepository.findById(id).get().status

    private fun setStatus(id: Long, status: PlannedServiceStatus) {
        val entity = plannedServiceRepository.findById(id).get()
        entity.status = status
        plannedServiceRepository.save(entity)
    }

    private fun updateRequest(
        scope: PlannedServiceScope,
        from: LocalTime? = LocalTime.of(10, 0),
        to: LocalTime? = LocalTime.of(11, 0),
        type: PlannedServiceRecurrenceType = PlannedServiceRecurrenceType.WEEKLY,
        until: LocalDate? = LocalDate.of(2026, 6, 1),
        date: LocalDate = LocalDate.of(2026, 5, 4),
        title: String = "Geändert"
    ) = PlannedServiceUpdateRequest(
        scope = scope, date = date, startTime = from, endTime = to, recurrenceType = type, seriesUntil = until,
        weekdays = setOf(DayOfWeek.MONDAY), title = title
    )

    @Test
    fun cancel_this_cancelsOnlyThatTermAndWritesAudit() {
        val ids = mondaySeries()

        val result = service.cancel(ids[1], PlannedServiceScope.THIS)

        assertThat(result).isEqualTo(PlannedServiceCancelResult.Success(PlannedServiceScopeResponse(1, 0)))
        assertThat(ids.map { statusOf(it) }).containsExactly(
            PlannedServiceStatus.OPEN, PlannedServiceStatus.CANCELLED, PlannedServiceStatus.OPEN,
            PlannedServiceStatus.OPEN, PlannedServiceStatus.OPEN
        )
        assertThat(auditLogRepository.findAll().map { it.action }).contains(PlannedServiceAuditAction.CANCEL)
    }

    @Test
    fun cancel_thisAndFollowing_skipsTakenOver() {
        val ids = mondaySeries()
        setStatus(ids[3], PlannedServiceStatus.TAKEN_OVER)

        val result = service.cancel(ids[2], PlannedServiceScope.THIS_AND_FOLLOWING)

        assertThat(result).isEqualTo(PlannedServiceCancelResult.Success(PlannedServiceScopeResponse(2, 1)))
        assertThat(ids.map { statusOf(it) }).containsExactly(
            PlannedServiceStatus.OPEN, PlannedServiceStatus.OPEN, PlannedServiceStatus.CANCELLED,
            PlannedServiceStatus.TAKEN_OVER, PlannedServiceStatus.CANCELLED
        )
    }

    @Test
    fun cancel_all_cancelsEveryOpenTerm() {
        val ids = mondaySeries()

        service.cancel(ids[4], PlannedServiceScope.ALL)

        assertThat(ids.map { statusOf(it) }).containsOnly(PlannedServiceStatus.CANCELLED)
    }

    @Test
    fun cancel_thisOnTakenOverOrCancelled_isNotCancellable() {
        val ids = mondaySeries()
        setStatus(ids[0], PlannedServiceStatus.TAKEN_OVER)
        setStatus(ids[1], PlannedServiceStatus.CANCELLED)

        assertThat(service.cancel(ids[0], PlannedServiceScope.THIS)).isEqualTo(PlannedServiceCancelResult.NotCancellable)
        assertThat(service.cancel(ids[1], PlannedServiceScope.THIS)).isEqualTo(PlannedServiceCancelResult.NotCancellable)
        assertThat(statusOf(ids[0])).isEqualTo(PlannedServiceStatus.TAKEN_OVER)
    }

    @Test
    fun cancel_unknownOrWithoutWriteRight() {
        val ids = mondaySeries()
        whenever(accessService.canWriteEntries(institution.id!!)).thenReturn(false)

        assertThat(service.cancel(ids[0], PlannedServiceScope.THIS)).isEqualTo(PlannedServiceCancelResult.Forbidden)
        assertThat(service.cancel(9999, PlannedServiceScope.THIS)).isEqualTo(PlannedServiceCancelResult.NotFound)
        assertThat(statusOf(ids[0])).isEqualTo(PlannedServiceStatus.OPEN)
    }

    @Test
    fun reactivate_this_setsOpenAgain() {
        val ids = mondaySeries()
        service.cancel(ids[1], PlannedServiceScope.THIS)

        val result = service.reactivate(ids[1], PlannedServiceScope.THIS)

        assertThat(result).isEqualTo(PlannedServiceReactivateResult.Success(PlannedServiceScopeResponse(1, 0)))
        assertThat(statusOf(ids[1])).isEqualTo(PlannedServiceStatus.OPEN)
    }

    @Test
    fun reactivate_openTermWithScopeThis_isNotCancelled() {
        val ids = mondaySeries()

        assertThat(service.reactivate(ids[0], PlannedServiceScope.THIS)).isEqualTo(PlannedServiceReactivateResult.NotCancelled)
    }

    @Test
    fun reactivate_slotTakenMeanwhile_returnsOverlapAndChangesNothing() {
        val ids = mondaySeries()
        service.cancel(ids[1], PlannedServiceScope.THIS)
        service.create(request(date = LocalDate.of(2026, 5, 11), from = LocalTime.of(10, 30), to = LocalTime.of(11, 30)))

        val result = service.reactivate(ids[1], PlannedServiceScope.THIS)

        assertThat(result).isEqualTo(PlannedServiceReactivateResult.Overlap(listOf(LocalDate.of(2026, 5, 11))))
        assertThat(statusOf(ids[1])).isEqualTo(PlannedServiceStatus.CANCELLED)
    }

    @Test
    fun update_this_changesTimeContentAndDate_withoutSelfConflict() {
        val ids = mondaySeries()

        val sameSlot = service.update(ids[0], updateRequest(PlannedServiceScope.THIS))
        val moved = service.update(
            ids[1], updateRequest(PlannedServiceScope.THIS, from = LocalTime.of(14, 0), to = LocalTime.of(15, 0), date = LocalDate.of(2026, 5, 12))
        ) as PlannedServiceUpdateResult.Success

        assertThat(sameSlot).isInstanceOf(PlannedServiceUpdateResult.Success::class.java)
        val entity = plannedServiceRepository.findById(ids[1]).get()
        assertThat(entity.start).isEqualTo(LocalDate.of(2026, 5, 12).atTime(14, 0))
        assertThat(entity.title).isEqualTo("Geändert")
        assertThat(moved.response.plannedServices).hasSize(1)
        assertThat(plannedServiceRepository.findById(ids[2]).get().title).isEqualTo("Termin")
    }

    @Test
    fun update_this_onTakenOverOrCancelled_isNotEditable() {
        val ids = mondaySeries()
        setStatus(ids[0], PlannedServiceStatus.TAKEN_OVER)
        setStatus(ids[1], PlannedServiceStatus.CANCELLED)

        assertThat(service.update(ids[0], updateRequest(PlannedServiceScope.THIS))).isEqualTo(PlannedServiceUpdateResult.NotEditable)
        assertThat(service.update(ids[1], updateRequest(PlannedServiceScope.THIS))).isEqualTo(PlannedServiceUpdateResult.NotEditable)
    }

    @Test
    fun update_this_overlappingOtherTerm_returnsOverlap() {
        val ids = mondaySeries()
        service.create(request(date = LocalDate.of(2026, 5, 6), from = LocalTime.of(9, 0), to = LocalTime.of(10, 0)))

        val result = service.update(ids[0], updateRequest(PlannedServiceScope.THIS, from = LocalTime.of(9, 30), to = LocalTime.of(10, 30), date = LocalDate.of(2026, 5, 6)))

        assertThat(result).isEqualTo(PlannedServiceUpdateResult.Overlap(listOf(LocalDate.of(2026, 5, 6))))
        assertThat(plannedServiceRepository.findById(ids[0]).get().start).isEqualTo(LocalDate.of(2026, 5, 4).atTime(10, 0))
    }

    @Test
    fun update_all_keepsIdsAndSkipsTakenOverAndCancelledDays() {
        val ids = mondaySeries()
        setStatus(ids[1], PlannedServiceStatus.TAKEN_OVER)
        setStatus(ids[2], PlannedServiceStatus.CANCELLED)

        val result = service.update(
            ids[4], updateRequest(PlannedServiceScope.ALL, from = LocalTime.of(12, 0), to = LocalTime.of(13, 0))
        ) as PlannedServiceUpdateResult.Success

        assertThat(result.response.plannedServices.map { it.id }).containsExactly(ids[0], ids[3], ids[4])
        assertThat(plannedServiceRepository.findById(ids[0]).get().start!!.toLocalTime()).isEqualTo(LocalTime.of(12, 0))
        assertThat(plannedServiceRepository.findById(ids[1]).get().start!!.toLocalTime()).isEqualTo(LocalTime.of(10, 0))
        assertThat(plannedServiceRepository.findById(ids[2]).get().title).isEqualTo("Termin")
        assertThat(plannedServiceRepository.count()).isEqualTo(5)
    }

    @Test
    fun update_all_shorterUntil_removesSurplusAndLongerUntil_addsTerms() {
        val ids = mondaySeries()

        service.update(ids[0], updateRequest(PlannedServiceScope.ALL, until = LocalDate.of(2026, 5, 18)))
        assertThat(plannedServiceRepository.count()).isEqualTo(3)
        assertThat(plannedServiceRepository.findById(ids[3])).isEmpty

        val result = service.update(ids[0], updateRequest(PlannedServiceScope.ALL, until = LocalDate.of(2026, 6, 8))) as PlannedServiceUpdateResult.Success
        assertThat(result.response.plannedServices.map { it.date }).containsExactly(
            LocalDate.of(2026, 5, 4), LocalDate.of(2026, 5, 11), LocalDate.of(2026, 5, 18),
            LocalDate.of(2026, 5, 25), LocalDate.of(2026, 6, 1), LocalDate.of(2026, 6, 8)
        )
        assertThat(result.response.plannedServices.take(3).map { it.id }).containsExactly(ids[0], ids[1], ids[2])
    }

    @Test
    fun update_thisAndFollowing_splitsSeries() {
        val ids = mondaySeries()

        val result = service.update(
            ids[2], updateRequest(PlannedServiceScope.THIS_AND_FOLLOWING, from = LocalTime.of(15, 0), to = LocalTime.of(16, 0))
        ) as PlannedServiceUpdateResult.Success

        val oldSeriesId = plannedServiceRepository.findById(ids[0]).get().series!!.id
        assertThat(result.response.seriesId).isNotEqualTo(oldSeriesId)
        assertThat(plannedServiceRepository.findById(ids[1]).get().series!!.id).isEqualTo(oldSeriesId)
        assertThat(plannedServiceRepository.findById(ids[2]).get().series!!.id).isEqualTo(result.response.seriesId)
        assertThat(plannedServiceRepository.findById(ids[0]).get().start!!.toLocalTime()).isEqualTo(LocalTime.of(10, 0))
        assertThat(plannedServiceRepository.findById(ids[3]).get().start!!.toLocalTime()).isEqualTo(LocalTime.of(15, 0))
        val oldSeries = plannedServiceRepository.findById(ids[0]).get().series!!
        assertThat(oldSeries.seriesUntil).isEqualTo(LocalDate.of(2026, 5, 17))
    }

    @Test
    fun update_all_overlappingOtherTerm_returnsOverlapAndKeepsData() {
        val ids = mondaySeries()
        service.create(request(date = LocalDate.of(2026, 5, 18), from = LocalTime.of(15, 0), to = LocalTime.of(16, 0)))

        val result = service.update(ids[0], updateRequest(PlannedServiceScope.ALL, from = LocalTime.of(15, 30), to = LocalTime.of(16, 30)))

        assertThat(result).isEqualTo(PlannedServiceUpdateResult.Overlap(listOf(LocalDate.of(2026, 5, 18))))
        assertThat(plannedServiceRepository.findById(ids[1]).get().start!!.toLocalTime()).isEqualTo(LocalTime.of(10, 0))
    }

    @Test
    fun update_outsidePlanOrWithoutRight_isRejected() {
        val ids = mondaySeries()

        assertThat(service.update(ids[0], updateRequest(PlannedServiceScope.ALL, until = LocalDate.of(2027, 1, 4))))
            .isEqualTo(PlannedServiceUpdateResult.OutsideAssistancePlan)
        whenever(accessService.canWriteEntries(institution.id!!)).thenReturn(false)
        assertThat(service.update(ids[0], updateRequest(PlannedServiceScope.THIS))).isEqualTo(PlannedServiceUpdateResult.Forbidden)
        assertThat(service.update(9999, updateRequest(PlannedServiceScope.THIS))).isEqualTo(PlannedServiceUpdateResult.NotFound)
    }
}
