package de.vinz.openfls.domains.services.service

import de.vinz.openfls.architecture.InternalEntityApi
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanService
import de.vinz.openfls.domains.categories.entity.Category
import de.vinz.openfls.domains.categories.service.CategoryTemplateService
import de.vinz.openfls.domains.clients.entity.Client
import de.vinz.openfls.domains.clients.service.ClientService
import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.goals.entity.Goal
import de.vinz.openfls.domains.goals.service.GoalService
import de.vinz.openfls.domains.hourTypes.entity.HourType
import de.vinz.openfls.domains.hourTypes.service.HourTypeService
import de.vinz.openfls.domains.institutions.entity.Institution
import de.vinz.openfls.domains.institutions.service.InstitutionService
import de.vinz.openfls.domains.permissions.service.AccessService
import de.vinz.openfls.domains.permissions.service.PermissionService
import de.vinz.openfls.domains.plannedServices.service.PlannedServiceService
import de.vinz.openfls.domains.services.dto.AssistancePlanEmployeeServiceMinutesDto
import de.vinz.openfls.domains.services.dto.AssistancePlanServiceMinutesDto
import de.vinz.openfls.domains.services.dto.ClientLatestServiceResponse
import de.vinz.openfls.domains.services.dto.ClientGoalUsageDto
import de.vinz.openfls.domains.services.dto.ClientServiceMinutesDto
import de.vinz.openfls.domains.services.dto.ClientTeamMemberDto
import de.vinz.openfls.domains.services.dto.ClientServicesByDateResponse
import de.vinz.openfls.domains.services.dto.ClientWeeklyMinutesResponse
import de.vinz.openfls.domains.services.dto.ContingentEvaluationServiceDto
import de.vinz.openfls.domains.services.dto.IdReferenceRequest
import de.vinz.openfls.domains.services.dto.InstitutionClientLastServiceDto
import de.vinz.openfls.domains.services.dto.InstitutionEmployeeLastServiceDto
import de.vinz.openfls.domains.services.dto.InstitutionLatestServiceResponse
import de.vinz.openfls.domains.services.dto.ServiceCalendarDto
import de.vinz.openfls.domains.services.dto.ServicePlanningCalendarDto
import de.vinz.openfls.domains.services.dto.ServiceCreateRequest
import de.vinz.openfls.domains.services.dto.ServiceCreateResult
import de.vinz.openfls.domains.services.dto.ServiceDeleteResult
import de.vinz.openfls.domains.services.dto.ServiceDto
import de.vinz.openfls.domains.services.dto.ServiceGetResult
import de.vinz.openfls.domains.services.dto.ServiceListItemResponse
import de.vinz.openfls.domains.services.dto.ServiceUpdateRequest
import de.vinz.openfls.domains.services.dto.ServiceUpdateResult
import de.vinz.openfls.domains.services.dto.ServiceWithGoalsAndCategoriesResponse
import de.vinz.openfls.domains.services.entity.Service
import de.vinz.openfls.domains.services.repository.ServiceRepository
import org.springframework.data.domain.PageRequest
import org.springframework.data.repository.findByIdOrNull
import org.springframework.transaction.annotation.Transactional
import java.time.DayOfWeek
import java.time.Duration
import java.time.LocalDate
import java.time.temporal.TemporalAdjusters
import java.time.LocalDateTime

@org.springframework.stereotype.Service
class ServiceService(
    private val serviceRepository: ServiceRepository,
    private val clientService: ClientService,
    private val assistancePlanService: AssistancePlanService,
    private val employeeService: EmployeeService,
    private val hourTypeService: HourTypeService,
    private val institutionService: InstitutionService,
    private val goalService: GoalService,
    private val categoryTemplateService: CategoryTemplateService,
    private val accessService: AccessService,
    private val permissionService: PermissionService,
    private val plannedServiceService: PlannedServiceService
) {

    private enum class MissingReference { CLIENT, ASSISTANCE_PLAN, HOUR_TYPE, INSTITUTION, GOAL, CATEGORY }

    private class ServiceReferences(
        val client: Client,
        val assistancePlan: AssistancePlan,
        val hourType: HourType,
        val institution: Institution,
        val goals: MutableSet<Goal>,
        val categories: MutableSet<Category>
    )

    private sealed interface ReferenceLookup {
        class Found(val references: ServiceReferences) : ReferenceLookup
        class Missing(val reference: MissingReference) : ReferenceLookup
    }

    @Transactional
    fun create(request: ServiceCreateRequest): ServiceCreateResult {
        if (!accessService.canWriteEntries(request.institutionId)) {
            return ServiceCreateResult.Forbidden
        }

        val references = when (val lookup = resolveReferences(
            request.clientId, request.institutionId, request.assistancePlanId, request.hourTypeId,
            request.goals, request.categorys
        )) {
            is ReferenceLookup.Missing -> return lookup.reference.toCreateResult()
            is ReferenceLookup.Found -> lookup.references
        }

        if (isClientArchived(references.client, references.assistancePlan)) {
            return ServiceCreateResult.ClientArchived
        }
        if (request.start >= request.end) {
            return ServiceCreateResult.InvalidTimeRange
        }

        val saved = serviceRepository.save(
            Service(
                start = request.start,
                end = request.end,
                minutes = minutesBetween(request.start, request.end),
                title = request.title,
                content = request.content,
                groupService = request.groupService,
                unfinished = request.unfinished,
                client = references.client,
                employee = employeeService.getEntityById(accessService.getId())
                    ?: throw IllegalStateException("current user not found"),
                institution = references.institution,
                hourType = references.hourType,
                assistancePlan = references.assistancePlan,
                goals = references.goals,
                categorys = references.categories
            )
        )

        return ServiceCreateResult.Success(ServiceWithGoalsAndCategoriesResponse.from(saved))
    }

    @Transactional
    fun update(id: Long, request: ServiceUpdateRequest): ServiceUpdateResult {
        if (!accessService.canWriteEntries(request.institutionId)) {
            return ServiceUpdateResult.Forbidden
        }

        val existing = serviceRepository.findByIdOrNull(id)
            ?: return ServiceUpdateResult.NotFound
        if (!isAdminOrOwner(existing)) {
            return ServiceUpdateResult.Forbidden
        }

        val references = when (val lookup = resolveReferences(
            request.clientId, request.institutionId, request.assistancePlanId, request.hourTypeId,
            request.goals, request.categorys
        )) {
            is ReferenceLookup.Missing -> return lookup.reference.toUpdateResult()
            is ReferenceLookup.Found -> lookup.references
        }

        if (isClientArchived(existing.client, existing.assistancePlan) ||
            isClientArchived(references.client, references.assistancePlan)
        ) {
            return ServiceUpdateResult.ClientArchived
        }
        if (request.start >= request.end) {
            return ServiceUpdateResult.InvalidTimeRange
        }
        // Der Bezug zur geplanten Leistung bleibt bestehen: Klient:in und Hilfeplan einer übernommenen Leistung sind fest.
        if ((request.clientId != existing.client?.id || request.assistancePlanId != existing.assistancePlan?.id) &&
            plannedServiceService.isTakenOverServiceId(id)
        ) {
            return ServiceUpdateResult.PlannedServiceLinked
        }

        existing.apply {
            start = request.start
            end = request.end
            minutes = minutesBetween(request.start, request.end)
            title = request.title
            content = request.content
            groupService = request.groupService
            unfinished = request.unfinished
            client = references.client
            institution = references.institution
            hourType = references.hourType
            assistancePlan = references.assistancePlan
            goals.clear()
            goals.addAll(references.goals)
            categorys.clear()
            categorys.addAll(references.categories)
        }

        return ServiceUpdateResult.Success(ServiceWithGoalsAndCategoriesResponse.from(serviceRepository.save(existing)))
    }

    @Transactional
    fun delete(id: Long): ServiceDeleteResult {
        val existing = serviceRepository.findByIdOrNull(id)
            ?: return ServiceDeleteResult.NotFound
        if (!isAdminOrOwner(existing)) {
            return ServiceDeleteResult.Forbidden
        }
        if (isClientArchived(existing.client, existing.assistancePlan)) {
            return ServiceDeleteResult.ClientArchived
        }

        val response = ServiceWithGoalsAndCategoriesResponse.from(existing)
        plannedServiceService.releaseByTakenOverServiceId(id)
        serviceRepository.delete(existing)

        return ServiceDeleteResult.Success(response)
    }

    /** Leistungen einer Person im Zeitraum [from, until) für den Planungskalender; sichtbar nach der üblichen Regel (Admin, eigene, lesbare Bereiche). */
    @Transactional(readOnly = true)
    fun getPlanningCalendarServicesByEmployeeId(
        employeeId: Long, viewerId: Long, readableInstitutionIds: List<Long>, isAdmin: Boolean, from: LocalDateTime, until: LocalDateTime
    ): List<ServicePlanningCalendarDto> = serviceRepository.findPlanningCalendarByEmployeeId(
        employeeId, viewerId, readableInstitutionIds.ifEmpty { listOf(-1L) }, isAdmin, from, until
    )

    @Transactional(readOnly = true)
    fun getPlanningCalendarServicesByClientId(
        clientId: Long, viewerId: Long, readableInstitutionIds: List<Long>, isAdmin: Boolean, from: LocalDateTime, until: LocalDateTime
    ): List<ServicePlanningCalendarDto> = serviceRepository.findPlanningCalendarByClientId(
        clientId, viewerId, readableInstitutionIds.ifEmpty { listOf(-1L) }, isAdmin, from, until
    )

    @Transactional(readOnly = true)
    fun getPlanningCalendarServicesByInstitutionId(
        institutionId: Long, from: LocalDateTime, until: LocalDateTime
    ): List<ServicePlanningCalendarDto> = serviceRepository.findPlanningCalendarByInstitutionId(institutionId, from, until)

    @InternalEntityApi
    @Transactional(readOnly = true)
    fun getEntityById(id: Long): Service? = serviceRepository.findByIdOrNull(id)

    @Transactional(readOnly = true)
    fun getById(id: Long): ServiceGetResult {
        val entity = (if (id > 0) serviceRepository.findByIdOrNull(id) else null)
            ?: return ServiceGetResult.NotFound

        if (!accessService.isAdmin() && !accessService.canReadEntries(entity.institution?.id ?: 0)) {
            return ServiceGetResult.Forbidden
        }

        return ServiceGetResult.Success(ServiceWithGoalsAndCategoriesResponse.from(entity))
    }

    @Transactional(readOnly = true)
    fun getServicesByAssistancePlanId(assistancePlanId: Long): List<ServiceWithGoalsAndCategoriesResponse>? {
        if (assistancePlanId <= 0 || !assistancePlanService.existsById(assistancePlanId)) {
            return null
        }

        return serviceRepository.findAllByAssistancePlanId(assistancePlanId)
            .map { ServiceWithGoalsAndCategoriesResponse.from(it) }
    }

    @Transactional(readOnly = true)
    fun getServicesOutsideAssistancePlanPeriodByEmployeeId(employeeId: Long): List<ServiceListItemResponse> {
        return serviceRepository.findOutsideAssistancePlanPeriodByEmployeeId(employeeId).map(ServiceListItemResponse::from)
    }

    @Transactional(readOnly = true)
    fun getServicesOutsideAssistancePlanPeriodByInstitutionId(institutionId: Long): List<ServiceListItemResponse> {
        return serviceRepository.findOutsideAssistancePlanPeriodByInstitutionId(institutionId).map(ServiceListItemResponse::from)
    }

    @Transactional(readOnly = true)
    fun getServicesByEmployeeIdAndStartAndEnd(
        employeeId: Long,
        start: LocalDate,
        end: LocalDate
    ): List<ServiceListItemResponse> {
        val userId = accessService.getId()
        val isAdmin = accessService.isAdmin()
        val leadingInstitutionIds = permissionService.getLeadingInstitutionIdsByEmployee(userId)

        return serviceRepository.findByEmployeeAndStartAndEnd(employeeId, start, end)
            .map(ServiceListItemResponse::from)
            .filter { isAdmin || it.employee.id == userId || leadingInstitutionIds.contains(it.institution.id) }
            .sortedBy { it.start }
    }

    @Transactional(readOnly = true)
    fun getServicesByInstitutionIdAndEmployeeIdAndClientIdAndStartAndEnd(
        institutionId: Long,
        employeeId: Long,
        clientId: Long,
        start: LocalDate,
        end: LocalDate
    ): List<ServiceListItemResponse> {
        return serviceRepository.findWithRelationsByFilter(
            institutionId,
            accessService.getReadRightsInstitutionIds(),
            employeeId,
            clientId,
            start,
            end
        ).map(ServiceListItemResponse::from)
    }

    @Transactional(readOnly = true)
    fun getClientServicesByDate(clientId: Long, date: LocalDate): ClientServicesByDateResponse {
        val services = serviceRepository
            .findServiceTimeSlotProjectionByClientIdAndStartIsBetween(clientId, date)

        return ClientServicesByDateResponse(
            clientId = clientId,
            services = services.map { service ->
                ClientServicesByDateResponse.ClientServicesByDateEntry(
                    id = service.id,
                    timepoint = "${service.start.toLocalTime()} - ${service.end.toLocalTime()}",
                    employeeName = "${service.employeeFirstname.first()}. ${service.employeeLastname}"
                )
            }
        )
    }

    @Transactional(readOnly = true)
    fun countServicesByEmployeeId(employeeId: Long): Long {
        return serviceRepository.countByEmployeeId(employeeId)
    }

    @Transactional(readOnly = true)
    fun countServicesByClientId(clientId: Long): Long {
        return serviceRepository.countByClientId(clientId)
    }

    /** Alle Leistungen (nicht nur die sichtbaren), die dem Ziel zugeordnet sind. */
    @Transactional(readOnly = true)
    fun countServicesByGoalId(goalId: Long): Long = serviceRepository.countByGoalId(goalId)

    /** Leistungen des Hilfeplans, die vor `start` oder nach `end` (einschließlich Endtag) beginnen. */
    @Transactional(readOnly = true)
    fun countServicesByAssistancePlanIdOutsidePeriod(assistancePlanId: Long, start: java.time.LocalDate, end: java.time.LocalDate): Long =
        serviceRepository.countByAssistancePlanIdOutsidePeriod(assistancePlanId, start.atStartOfDay(), end.plusDays(1).atStartOfDay())

    @Transactional(readOnly = true)
    fun countServicesByAssistancePlanId(assistancePlanId: Long): Long {
        return serviceRepository.countByAssistancePlanId(assistancePlanId)
    }

    /**
     * Latest entries of a client, already restricted to what the requesting employee
     * may read: own entries always, foreign entries only for readable institutions.
     */
    @Transactional(readOnly = true)
    fun getLatestServicesByClientId(
        clientId: Long,
        employeeId: Long,
        readableInstitutionIds: List<Long>,
        isAdmin: Boolean,
        limit: Int
    ): List<ClientLatestServiceResponse> {
        if (limit <= 0) {
            return emptyList()
        }
        return serviceRepository.findLatestByClientId(
            clientId = clientId,
            employeeId = employeeId,
            readableInstitutionIds = readableInstitutionIds.ifEmpty { listOf(-1L) },
            isAdmin = isAdmin,
            pageable = PageRequest.of(0, limit)
        )
    }

    /**
     * Documented minutes per calendar week (Monday start) for the last [weeks] completed weeks,
     * oldest first; weeks without entries are included with 0. The running week is left out so it
     * does not look like a gap. Same visibility rule as [getLatestServicesByClientId].
     */
    @Transactional(readOnly = true)
    fun getWeeklyMinutesByClientId(
        clientId: Long,
        employeeId: Long,
        readableInstitutionIds: List<Long>,
        isAdmin: Boolean,
        weeks: Int,
        today: LocalDate
    ): List<ClientWeeklyMinutesResponse> {
        if (weeks <= 0) {
            return emptyList()
        }
        val currentWeekStart = mondayOf(today)
        val firstWeekStart = currentWeekStart.minusWeeks(weeks.toLong())
        val rows = serviceRepository.findMinutesByClientIdAndStartBetween(
            clientId = clientId,
            employeeId = employeeId,
            readableInstitutionIds = readableInstitutionIds.ifEmpty { listOf(-1L) },
            isAdmin = isAdmin,
            from = firstWeekStart.atStartOfDay(),
            until = currentWeekStart.atStartOfDay()
        )

        return weeklyMinutesOf(rows, firstWeekStart, weeks)
    }

    /**
     * Documented minutes of a whole institution per calendar week, same shape and week rules as
     * [getWeeklyMinutesByClientId]. Only for callers that already checked the leadership of the institution.
     */
    @Transactional(readOnly = true)
    fun getWeeklyMinutesByInstitutionId(institutionId: Long, weeks: Int, today: LocalDate): List<ClientWeeklyMinutesResponse> {
        if (weeks <= 0) {
            return emptyList()
        }
        val currentWeekStart = mondayOf(today)
        val firstWeekStart = currentWeekStart.minusWeeks(weeks.toLong())
        val rows = serviceRepository.findMinutesByInstitutionIdAndStartBetween(
            institutionId = institutionId,
            from = firstWeekStart.atStartOfDay(),
            until = currentWeekStart.atStartOfDay()
        )

        return weeklyMinutesOf(rows, firstWeekStart, weeks)
    }

    private fun weeklyMinutesOf(rows: List<ClientServiceMinutesDto>, firstWeekStart: LocalDate, weeks: Int): List<ClientWeeklyMinutesResponse> {
        val minutesByWeek = rows.groupBy { mondayOf(it.start.toLocalDate()) }
            .mapValues { (_, weekRows) -> weekRows.sumOf { it.minutes } }

        return (0 until weeks).map { index ->
            val weekStart = firstWeekStart.plusWeeks(index.toLong())
            ClientWeeklyMinutesResponse(weekStart, minutesByWeek[weekStart] ?: 0)
        }
    }

    /** Beginn der letzten Leistung je Klient:in des Bereichs; Klient:innen ohne Leistung fehlen. */
    @Transactional(readOnly = true)
    fun getLastServiceStartsByClientInstitutionId(institutionId: Long): List<InstitutionClientLastServiceDto> =
        serviceRepository.findLastStartsPerClientByClientInstitutionId(institutionId)

    /** Beginn der letzten im Bereich dokumentierten Leistung je Fachkraft. */
    @Transactional(readOnly = true)
    fun getLastServiceStartsByInstitutionId(institutionId: Long): List<InstitutionEmployeeLastServiceDto> =
        serviceRepository.findLastStartsPerEmployeeByInstitutionId(institutionId)

    /** Letzte Leistungen eines Bereichs ohne Inhalt, nur für Aufrufer, die die Leitung des Bereichs geprüft haben. */
    @Transactional(readOnly = true)
    fun getLatestServicesByInstitutionId(institutionId: Long, limit: Int): List<InstitutionLatestServiceResponse> {
        if (limit <= 0) {
            return emptyList()
        }
        return serviceRepository.findLatestByInstitutionId(institutionId, PageRequest.of(0, limit))
    }

    @Transactional(readOnly = true)
    fun countServicesOutsideAssistancePlanPeriodByInstitutionId(institutionId: Long): Long =
        serviceRepository.countOutsideAssistancePlanPeriodByInstitutionId(institutionId)

    @Transactional(readOnly = true)
    fun getTeamByAssistancePlanId(assistancePlanId: Long, employeeId: Long, readableInstitutionIds: List<Long>, isAdmin: Boolean): List<ClientTeamMemberDto> =
        serviceRepository.findTeamByAssistancePlanId(assistancePlanId, employeeId, readableInstitutionIds.ifEmpty { listOf(-1L) }, isAdmin)

    @Transactional(readOnly = true)
    fun getGoalUsageByAssistancePlanId(assistancePlanId: Long, employeeId: Long, readableInstitutionIds: List<Long>, isAdmin: Boolean): List<ClientGoalUsageDto> =
        serviceRepository.findGoalUsageByAssistancePlanId(assistancePlanId, employeeId, readableInstitutionIds.ifEmpty { listOf(-1L) }, isAdmin)

    @Transactional(readOnly = true)
    fun countVisibleServicesByAssistancePlanId(assistancePlanId: Long, employeeId: Long, readableInstitutionIds: List<Long>, isAdmin: Boolean): Long =
        serviceRepository.countVisibleByAssistancePlanId(assistancePlanId, employeeId, readableInstitutionIds.ifEmpty { listOf(-1L) }, isAdmin)

    /** Beginn und Dauer aller Leistungen eines Hilfeplans zwischen [from] und [until] (inklusive), ohne Sichtbarkeitsfilter wie die Stundenauswertung des Plans. */
    @Transactional(readOnly = true)
    fun getMinutesByAssistancePlanIdAndPeriod(assistancePlanId: Long, from: LocalDate, until: LocalDate): List<ClientServiceMinutesDto> {
        return serviceRepository.findMinutesByAssistancePlanIdAndStartBetween(
            assistancePlanId, from.atStartOfDay(), until.plusDays(1).atStartOfDay()
        )
    }

    /** Erfasste Leistungen der Hilfepläne im Zeitraum [from] bis einschließlich [until], je Mitarbeiter:in (nur Dauer, nie Inhalte). */
    @Transactional(readOnly = true)
    fun getMinutesWithEmployeeByAssistancePlanIdsAndPeriod(
        assistancePlanIds: List<Long>, from: LocalDate, until: LocalDate
    ): List<AssistancePlanEmployeeServiceMinutesDto> {
        if (assistancePlanIds.isEmpty()) return emptyList()
        return serviceRepository.findMinutesWithEmployeeByAssistancePlanIdsAndStartBetween(
            assistancePlanIds, from.atStartOfDay(), until.plusDays(1).atStartOfDay()
        )
    }

    private fun mondayOf(date: LocalDate): LocalDate = date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))

    @Transactional(readOnly = true)
    fun getContingentEvaluationServicesByInstitutionIdAndYear(
        institutionId: Long,
        year: Int
    ): List<ContingentEvaluationServiceDto> {
        val start = LocalDate.of(year, 1, 1)
        val end = LocalDate.of(year, 12, 31)
        return serviceRepository
            .findContingentEvaluationServicesByInstitutionIdAndStartAndEnd(institutionId, start, end)
            .map(ContingentEvaluationServiceDto::from)
    }

    @Transactional(readOnly = true)
    fun getCalendarServicesByEmployeeIdAndStartAndEnd(
        employeeId: Long,
        start: LocalDate,
        end: LocalDate
    ): List<ServiceCalendarDto> {
        return serviceRepository.findServiceCalendarProjection(employeeId, start, end)
            .map(ServiceCalendarDto::from)
    }

    @Transactional(readOnly = true)
    fun getMinutesInPlanPeriodByAssistancePlanIdsAndStartAndEnd(
        assistancePlanIds: List<Long>,
        start: LocalDate,
        end: LocalDate
    ): List<AssistancePlanServiceMinutesDto> {
        return serviceRepository.findMinutesInPlanPeriodByAssistancePlanIdsAndStartAndEnd(assistancePlanIds, start, end)
            .map(AssistancePlanServiceMinutesDto::from)
    }

    @Transactional(readOnly = true)
    fun getMinutesInPlanPeriodByAssistancePlanIdsUntil(
        assistancePlanIds: List<Long>,
        until: LocalDate
    ): List<AssistancePlanServiceMinutesDto> {
        return serviceRepository.findMinutesInPlanPeriodByAssistancePlanIdsUntil(assistancePlanIds, until)
            .map(AssistancePlanServiceMinutesDto::from)
    }

    @Transactional(readOnly = true)
    fun getServicesByAssistancePlanIdAndHourTypeIdAndYearAndMonth(
        assistancePlanId: Long,
        hourTypeId: Long,
        year: Int,
        month: Int
    ): List<ServiceDto> {
        val start = LocalDate.of(year, month, 1)
        val end = start.plusMonths(1).minusDays(1)
        return getServicesByAssistancePlanIdAndHourTypeIdAndStartAndEnd(assistancePlanId, hourTypeId, start, end)
    }

    @Transactional(readOnly = true)
    fun getServicesByAssistancePlanIdAndHourTypeIdAndYear(
        assistancePlanId: Long,
        hourTypeId: Long,
        year: Int
    ): List<ServiceDto> {
        val start = LocalDate.of(year, 1, 1)
        val end = LocalDate.of(year, 12, 31)
        return getServicesByAssistancePlanIdAndHourTypeIdAndStartAndEnd(assistancePlanId, hourTypeId, start, end)
    }

    @Transactional(readOnly = true)
    fun getServicesByAssistancePlanIdAndHourTypeIdAndStartAndEnd(
        assistancePlanId: Long,
        hourTypeId: Long,
        start: LocalDate,
        end: LocalDate
    ): List<ServiceDto> {
        return serviceRepository.findByAssistancePlanIdAndHourTypeIdAndStartAndEnd(
            assistancePlanId, hourTypeId, start, end
        ).map(ServiceDto::from)
    }

    @Transactional(readOnly = true)
    fun getServicesByAssistancePlanIdAndYearAndMonth(
        assistancePlanId: Long,
        year: Int,
        month: Int
    ): List<ServiceDto> {
        val start = LocalDate.of(year, month, 1)
        val end = start.plusMonths(1).minusDays(1)
        return serviceRepository.findByAssistancePlanIdAndStartAndEnd(assistancePlanId, start, end)
            .map(ServiceDto::from)
    }

    /** Leistungen des Hilfeplans, die die Person sehen darf (Admin, eigene oder Leserecht im Bereich), mit Kategorien, nach Beginn sortiert. */
    @InternalEntityApi
    @Transactional(readOnly = true)
    fun getAllEntitiesVisibleByAssistancePlanId(
        assistancePlanId: Long,
        employeeId: Long,
        readableInstitutionIds: List<Long>,
        isAdmin: Boolean
    ): List<Service> =
        serviceRepository.findVisibleWithCategoriesByAssistancePlanId(
            assistancePlanId, employeeId, readableInstitutionIds.ifEmpty { listOf(-1L) }, isAdmin
        )

    @InternalEntityApi
    @Transactional(readOnly = true)
    fun getAllEntitiesByClientId(clientId: Long): List<Service> {
        return serviceRepository.findByClientIdOrderByStartAsc(clientId)
    }

    @InternalEntityApi
    @Transactional(readOnly = true)
    fun getAllEntitiesByAssistancePlanIdAndStartBetween(
        assistancePlanId: Long,
        start: LocalDateTime,
        end: LocalDateTime
    ): List<Service> {
        return serviceRepository.findServicesByAssistancePlanIdAndStartIsBetween(assistancePlanId, start, end)
    }

    @InternalEntityApi
    @Transactional(readOnly = true)
    fun getAllEntitiesByYearAndMonthAndHourTypeIdAndInstitutionIdAndSponsorId(
        year: Int,
        month: Int?,
        hourTypeId: Long,
        institutionId: Long?,
        sponsorId: Long?
    ): List<Service> {
        return when {
            institutionId != null && sponsorId != null && month != null ->
                serviceRepository.findAllByYearAndMonthAndHourTypeIdAndInstitutionIdAndSponsorId(
                    year = year, month = month, hourTypeId = hourTypeId, institutionId = institutionId, sponsorId = sponsorId
                )

            institutionId != null && sponsorId != null ->
                serviceRepository.findAllByYearAndHourTypeIdAndInstitutionIdAndSponsorId(
                    year = year, hourTypeId = hourTypeId, institutionId = institutionId, sponsorId = sponsorId
                )

            institutionId != null && month != null ->
                serviceRepository.findAllByYearAndMonthAndHourTypeIdAndInstitutionId(
                    year = year, month = month, hourTypeId = hourTypeId, institutionId = institutionId
                )

            sponsorId != null && month != null ->
                serviceRepository.findAllByYearAndMonthAndHourTypeIdAndSponsorId(
                    year = year, month = month, hourTypeId = hourTypeId, sponsorId = sponsorId
                )

            institutionId != null ->
                serviceRepository.findAllByYearAndHourTypeIdAndInstitutionId(
                    year = year, hourTypeId = hourTypeId, institutionId = institutionId
                )

            sponsorId != null ->
                serviceRepository.findAllByYearAndHourTypeIdAndSponsorId(
                    year = year, hourTypeId = hourTypeId, sponsorId = sponsorId
                )

            month != null ->
                serviceRepository.findAllByYearAndMonthAndHourTypeId(
                    year = year, month = month, hourTypeId = hourTypeId
                )

            else ->
                serviceRepository.findAllByYearAndHourTypeId(year = year, hourTypeId = hourTypeId)
        }
    }

    private fun resolveReferences(
        clientId: Long,
        institutionId: Long,
        assistancePlanId: Long,
        hourTypeId: Long,
        goalReferences: List<IdReferenceRequest>,
        categoryReferences: List<IdReferenceRequest>
    ): ReferenceLookup {
        val client = clientService.getEntityById(clientId)
            ?: return ReferenceLookup.Missing(MissingReference.CLIENT)
        val assistancePlan = assistancePlanService.getEntityById(assistancePlanId)
            ?: return ReferenceLookup.Missing(MissingReference.ASSISTANCE_PLAN)
        val hourType = hourTypeService.getEntityById(hourTypeId)
            ?: return ReferenceLookup.Missing(MissingReference.HOUR_TYPE)
        val institution = institutionService.getEntityById(institutionId)
            ?: return ReferenceLookup.Missing(MissingReference.INSTITUTION)

        val goals = goalReferences.map { it.id }.distinct()
            .map { goalService.getEntityById(it) ?: return ReferenceLookup.Missing(MissingReference.GOAL) }
            .toMutableSet()

        val categoryIds = categoryReferences.map { it.id }.distinct()
        val categories = categoryTemplateService.getAllCategoryEntitiesByIds(categoryIds)
        if (categories.size != categoryIds.size) {
            return ReferenceLookup.Missing(MissingReference.CATEGORY)
        }

        return ReferenceLookup.Found(
            ServiceReferences(client, assistancePlan, hourType, institution, goals, categories.toMutableSet())
        )
    }

    private fun MissingReference.toCreateResult(): ServiceCreateResult = when (this) {
        MissingReference.CLIENT -> ServiceCreateResult.ClientNotFound
        MissingReference.ASSISTANCE_PLAN -> ServiceCreateResult.AssistancePlanNotFound
        MissingReference.HOUR_TYPE -> ServiceCreateResult.HourTypeNotFound
        MissingReference.INSTITUTION -> ServiceCreateResult.InstitutionNotFound
        MissingReference.GOAL -> ServiceCreateResult.GoalNotFound
        MissingReference.CATEGORY -> ServiceCreateResult.CategoryNotFound
    }

    private fun MissingReference.toUpdateResult(): ServiceUpdateResult = when (this) {
        MissingReference.CLIENT -> ServiceUpdateResult.ClientNotFound
        MissingReference.ASSISTANCE_PLAN -> ServiceUpdateResult.AssistancePlanNotFound
        MissingReference.HOUR_TYPE -> ServiceUpdateResult.HourTypeNotFound
        MissingReference.INSTITUTION -> ServiceUpdateResult.InstitutionNotFound
        MissingReference.GOAL -> ServiceUpdateResult.GoalNotFound
        MissingReference.CATEGORY -> ServiceUpdateResult.CategoryNotFound
    }

    private fun isAdminOrOwner(service: Service): Boolean {
        return accessService.isAdmin() || service.employee?.id == accessService.getId()
    }

    private fun isClientArchived(client: Client?, assistancePlan: AssistancePlan?): Boolean {
        return client?.archived == true || assistancePlan?.client?.archived == true
    }

    private fun minutesBetween(start: LocalDateTime, end: LocalDateTime): Int {
        return Duration.between(start, end).toMinutes().toInt()
    }

    @Transactional(readOnly = true)
    fun countServicesByInstitutionId(institutionId: Long): Long = serviceRepository.countByInstitutionId(institutionId)

    @Transactional(readOnly = true)
    fun countServicesByHourTypeId(hourTypeId: Long): Long = serviceRepository.countByHourTypeId(hourTypeId)
}
