package de.vinz.openfls.domains.plannedServices.service

import de.vinz.openfls.architecture.InternalEntityApi
import de.vinz.openfls.common.audit.AuditActorService
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanService
import de.vinz.openfls.domains.categories.entity.Category
import de.vinz.openfls.domains.categories.service.CategoryTemplateService
import de.vinz.openfls.domains.employees.entity.Employee
import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.goals.entity.Goal
import de.vinz.openfls.domains.goals.service.GoalService
import de.vinz.openfls.domains.hourTypes.entity.HourType
import de.vinz.openfls.domains.hourTypes.service.HourTypeService
import de.vinz.openfls.domains.permissions.service.AccessService
import de.vinz.openfls.domains.plannedServices.PlannedServiceAuditAction
import de.vinz.openfls.domains.plannedServices.PlannedServiceRecurrenceType
import de.vinz.openfls.domains.plannedServices.PlannedServiceScope
import de.vinz.openfls.domains.plannedServices.PlannedServiceStatus
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCancelResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceOpenSlotDto
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCreateRequest
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCreateResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceDetailResponse
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceGetResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceReactivateResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceResponse
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceScopeResponse
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceSeriesInfoResponse
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceSeriesResponse
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceUpdateRequest
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceUpdateResult
import de.vinz.openfls.domains.plannedServices.entity.PlannedService
import de.vinz.openfls.domains.plannedServices.entity.PlannedServiceAuditLog
import de.vinz.openfls.domains.plannedServices.entity.PlannedServiceSeries
import de.vinz.openfls.domains.plannedServices.repository.PlannedServiceAuditLogRepository
import de.vinz.openfls.domains.plannedServices.repository.PlannedServiceRepository
import de.vinz.openfls.domains.plannedServices.repository.PlannedServiceSeriesRepository
import de.vinz.openfls.domains.services.dto.IdReferenceRequest
import de.vinz.openfls.domains.services.entity.Service as ServiceEntity
import org.springframework.data.repository.findByIdOrNull
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime

/**
 * Geplante Leistungen. Schreiben darf, wer im Bereich des Hilfeplans Schreibrecht hat (Mitarbeitende, Leitung, Admin).
 * Die Überlappungsprüfung gilt je Klient:in über alle Hilfepläne; abgesagte Termine blockieren nicht.
 * Übernommene Termine bleiben bei Absagen und Änderungen einer Serie unberührt.
 */
@Service
class PlannedServiceService(
    private val plannedServiceRepository: PlannedServiceRepository,
    private val seriesRepository: PlannedServiceSeriesRepository,
    private val auditLogRepository: PlannedServiceAuditLogRepository,
    private val assistancePlanService: AssistancePlanService,
    private val hourTypeService: HourTypeService,
    private val employeeService: EmployeeService,
    private val goalService: GoalService,
    private val categoryTemplateService: CategoryTemplateService,
    private val accessService: AccessService,
    private val auditActorService: AuditActorService,
    private val clock: Clock
) {

    private enum class ReferenceError {
        HOUR_TYPE_NOT_FOUND, HOUR_TYPE_NOT_IN_PLAN, EMPLOYEE_NOT_FOUND, EMPLOYEE_WITHOUT_WRITE_RIGHT, GOAL_NOT_FOUND, CATEGORY_NOT_FOUND
    }

    private class References(val hourType: HourType?, val assignee: Employee?, val goals: Set<Goal>, val categories: List<Category>)

    private sealed interface ReferenceLookup {
        class Found(val references: References) : ReferenceLookup
        class Failed(val error: ReferenceError) : ReferenceLookup
    }

    private class Content(val title: String, val content: String, val groupService: Boolean, val references: References)

    private class Rule(
        val type: PlannedServiceRecurrenceType,
        val intervalCount: Int,
        val weekdays: Set<DayOfWeek>,
        val startTime: LocalTime?,
        val endTime: LocalTime?
    )

    @Transactional
    fun create(request: PlannedServiceCreateRequest): PlannedServiceCreateResult {
        val plan = assistancePlanService.getEntityById(request.assistancePlanId)
            ?: return PlannedServiceCreateResult.AssistancePlanNotFound
        val institutionId = plan.institution?.id
        val client = plan.client
        if (plan.institution == null || institutionId == null || client == null) return PlannedServiceCreateResult.AssistancePlanNotFound
        if (!accessService.canWriteEntries(institutionId)) return PlannedServiceCreateResult.Forbidden
        if (client.archived) return PlannedServiceCreateResult.ClientArchived
        if (!validTimes(request.startTime, request.endTime)) return PlannedServiceCreateResult.InvalidTimeRange

        val until = when (request.recurrenceType) {
            PlannedServiceRecurrenceType.NONE -> request.date
            else -> request.seriesUntil ?: return PlannedServiceCreateResult.InvalidSeries
        }
        if (until.isBefore(request.date)) return PlannedServiceCreateResult.InvalidSeries
        if (request.date.isBefore(plan.start) || until.isAfter(plan.end)) return PlannedServiceCreateResult.OutsideAssistancePlan

        val dates = PlannedServiceRecurrence.expand(
            request.recurrenceType, request.intervalCount, request.weekdays, request.date, until
        )
        if (dates.size > PlannedServiceRecurrence.MAX_OCCURRENCES) {
            return PlannedServiceCreateResult.TooManyOccurrences(PlannedServiceRecurrence.MAX_OCCURRENCES)
        }
        if (dates.isEmpty()) return PlannedServiceCreateResult.InvalidSeries

        val references = when (val lookup = resolveReferences(
            plan, institutionId, request.hourTypeId, request.assignedEmployeeId, request.goals, request.categorys
        )) {
            is ReferenceLookup.Failed -> return lookup.error.toCreateResult()
            is ReferenceLookup.Found -> lookup.references
        }

        val conflicts = findOverlappingDates(client.id, dates, request.startTime, request.endTime, emptySet())
        if (conflicts.isNotEmpty()) return PlannedServiceCreateResult.Overlap(conflicts)

        val rule = Rule(request.recurrenceType, request.intervalCount, request.weekdays, request.startTime, request.endTime)
        val series = seriesRepository.save(newSeries(plan, rule, request.date, until))
        val content = Content(request.title, request.content, request.groupService, references)
        val saved = plannedServiceRepository.saveAll(dates.map { date ->
            fill(PlannedService(), series, plan, date, rule, content)
        }).toList()

        writeAudit(series.id, null, PlannedServiceAuditAction.CREATE, request.title, stamp(saved.first()), stamp(saved.last()), saved.size)

        return PlannedServiceCreateResult.Success(
            PlannedServiceSeriesResponse(series.id, saved.map(PlannedServiceResponse::from))
        )
    }

    @Transactional(readOnly = true)
    fun getById(id: Long): PlannedServiceGetResult {
        val entity = (if (id > 0) plannedServiceRepository.findByIdOrNull(id) else null)
            ?: return PlannedServiceGetResult.NotFound
        if (!accessService.canWriteEntries(institutionIdOf(entity))) return PlannedServiceGetResult.Forbidden
        val series = entity.series ?: return PlannedServiceGetResult.NotFound
        return PlannedServiceGetResult.Success(
            PlannedServiceDetailResponse(PlannedServiceResponse.from(entity), PlannedServiceSeriesInfoResponse.from(series))
        )
    }


    @InternalEntityApi
    @Transactional(readOnly = true)
    fun getEntityById(id: Long): PlannedService? = plannedServiceRepository.findByIdOrNull(id)

    @InternalEntityApi
    @Transactional
    fun getEntityByIdForUpdate(id: Long): PlannedService? = plannedServiceRepository.findByIdForUpdate(id)

    /** Setzt den Termin auf übernommen; die übernehmende Person ersetzt die geplante Zuweisung. */
    @InternalEntityApi
    @Transactional
    fun markTakenOver(planned: PlannedService, takenOverService: ServiceEntity, taker: Employee) {
        planned.status = PlannedServiceStatus.TAKEN_OVER
        planned.takenOverService = takenOverService
        planned.assignedEmployee = taker
        plannedServiceRepository.save(planned)
        writeAudit(
            seriesIdOf(planned), planned.id, PlannedServiceAuditAction.TAKE_OVER, planned.title, stamp(planned), stamp(planned), 1
        )
    }

    /** Wird die erfasste Leistung gelöscht, ist der Termin wieder offen und für alle übernehmbar. */
    @Transactional
    fun releaseByTakenOverServiceId(serviceId: Long) {
        val planned = plannedServiceRepository.findByTakenOverServiceId(serviceId) ?: return
        planned.status = PlannedServiceStatus.OPEN
        planned.takenOverService = null
        plannedServiceRepository.save(planned)
        writeAudit(
            seriesIdOf(planned), planned.id, PlannedServiceAuditAction.RELEASE, planned.title, stamp(planned), stamp(planned), 1
        )
    }

    /** Offene Termine der Hilfepläne in den Tagen [from] bis einschließlich [until] (für die Wochenauswertung der Zuteilungen). */
    @Transactional(readOnly = true)
    fun getOpenSlotsByAssistancePlanIdsAndPeriod(assistancePlanIds: List<Long>, from: LocalDate, until: LocalDate): List<PlannedServiceOpenSlotDto> =
        if (assistancePlanIds.isEmpty()) emptyList()
        else plannedServiceRepository.findOpenSlotsByAssistancePlanIdsAndPlannedDateBetween(assistancePlanIds, from, until)

    @Transactional(readOnly = true)
    fun isTakenOverServiceId(serviceId: Long): Boolean = plannedServiceRepository.findByTakenOverServiceId(serviceId) != null

    /** Sagt den Termin bzw. die offenen Termine im Geltungsbereich ab; übernommene bleiben unberührt und werden gezählt. */
    @Transactional
    fun cancel(id: Long, scope: PlannedServiceScope): PlannedServiceCancelResult {
        val target = plannedServiceRepository.findByIdOrNull(id) ?: return PlannedServiceCancelResult.NotFound
        if (!accessService.canWriteEntries(institutionIdOf(target))) return PlannedServiceCancelResult.Forbidden
        if (target.client?.archived == true) return PlannedServiceCancelResult.ClientArchived
        if (scope == PlannedServiceScope.THIS && target.status != PlannedServiceStatus.OPEN) {
            return PlannedServiceCancelResult.NotCancellable
        }

        val inScope = occurrencesInScope(target, scope)
        val open = inScope.filter { it.status == PlannedServiceStatus.OPEN }
        open.forEach { it.status = PlannedServiceStatus.CANCELLED }
        plannedServiceRepository.saveAll(open)
        if (open.isNotEmpty()) {
            writeAudit(
                seriesIdOf(target), target.id.takeIf { scope == PlannedServiceScope.THIS }, PlannedServiceAuditAction.CANCEL,
                target.title, stamp(open.first()), stamp(open.last()), open.size
            )
        }
        return PlannedServiceCancelResult.Success(
            PlannedServiceScopeResponse(open.size, inScope.count { it.status == PlannedServiceStatus.TAKEN_OVER })
        )
    }

    /** Aktiviert abgesagte Termine wieder; bei einer Überlappung mit inzwischen angelegten Terminen ändert sich nichts. */
    @Transactional
    fun reactivate(id: Long, scope: PlannedServiceScope): PlannedServiceReactivateResult {
        val target = plannedServiceRepository.findByIdOrNull(id) ?: return PlannedServiceReactivateResult.NotFound
        if (!accessService.canWriteEntries(institutionIdOf(target))) return PlannedServiceReactivateResult.Forbidden
        val client = target.client ?: return PlannedServiceReactivateResult.NotFound
        if (client.archived) return PlannedServiceReactivateResult.ClientArchived
        if (scope == PlannedServiceScope.THIS && target.status != PlannedServiceStatus.CANCELLED) {
            return PlannedServiceReactivateResult.NotCancelled
        }

        val inScope = occurrencesInScope(target, scope)
        val cancelled = inScope.filter { it.status == PlannedServiceStatus.CANCELLED }
        val conflicts = cancelled.filter { overlapsExisting(client.id, it) }.map { it.plannedDate }
        if (conflicts.isNotEmpty()) return PlannedServiceReactivateResult.Overlap(conflicts)

        cancelled.forEach { it.status = PlannedServiceStatus.OPEN }
        plannedServiceRepository.saveAll(cancelled)
        if (cancelled.isNotEmpty()) {
            writeAudit(
                seriesIdOf(target), target.id.takeIf { scope == PlannedServiceScope.THIS }, PlannedServiceAuditAction.REACTIVATE,
                target.title, stamp(cancelled.first()), stamp(cancelled.last()), cancelled.size
            )
        }
        return PlannedServiceReactivateResult.Success(
            PlannedServiceScopeResponse(cancelled.size, inScope.count { it.status == PlannedServiceStatus.TAKEN_OVER })
        )
    }

    @Transactional
    fun update(id: Long, request: PlannedServiceUpdateRequest): PlannedServiceUpdateResult {
        val target = plannedServiceRepository.findByIdOrNull(id) ?: return PlannedServiceUpdateResult.NotFound
        val institutionId = institutionIdOf(target)
        if (!accessService.canWriteEntries(institutionId)) return PlannedServiceUpdateResult.Forbidden
        val plan = target.assistancePlan ?: return PlannedServiceUpdateResult.NotFound
        val client = target.client ?: return PlannedServiceUpdateResult.NotFound
        if (client.archived) return PlannedServiceUpdateResult.ClientArchived
        if (!validTimes(request.startTime, request.endTime)) return PlannedServiceUpdateResult.InvalidTimeRange
        if (request.scope == PlannedServiceScope.THIS && target.status != PlannedServiceStatus.OPEN) {
            return PlannedServiceUpdateResult.NotEditable
        }

        val references = when (val lookup = resolveReferences(
            plan, institutionId, request.hourTypeId, request.assignedEmployeeId, request.goals, request.categorys
        )) {
            is ReferenceLookup.Failed -> return lookup.error.toUpdateResult()
            is ReferenceLookup.Found -> lookup.references
        }
        val content = Content(request.title, request.content, request.groupService, references)

        return if (request.scope == PlannedServiceScope.THIS) {
            updateSingle(target, plan, client.id, request, content)
        } else {
            updateSeriesRange(target, plan, client.id, request, content)
        }
    }

    private fun updateSingle(
        target: PlannedService, plan: AssistancePlan, clientId: Long, request: PlannedServiceUpdateRequest, content: Content
    ): PlannedServiceUpdateResult {
        if (request.date.isBefore(plan.start) || request.date.isAfter(plan.end)) return PlannedServiceUpdateResult.OutsideAssistancePlan
        val conflicts = findOverlappingDates(clientId, listOf(request.date), request.startTime, request.endTime, setOf(target.id))
        if (conflicts.isNotEmpty()) return PlannedServiceUpdateResult.Overlap(conflicts)

        val series = target.series ?: return PlannedServiceUpdateResult.NotFound
        val rule = Rule(series.recurrenceType, series.intervalCount, emptySet(), request.startTime, request.endTime)
        val saved = plannedServiceRepository.save(fill(target, series, plan, request.date, rule, content))
        writeAudit(series.id, saved.id, PlannedServiceAuditAction.UPDATE, saved.title, stamp(saved), stamp(saved), 1)
        return PlannedServiceUpdateResult.Success(PlannedServiceSeriesResponse(series.id, listOf(PlannedServiceResponse.from(saved))))
    }

    /**
     * Gilt für „dieser und folgende“ und „ganze Serie“: Die offenen Termine im Bereich werden nach der neuen Regel neu bestimmt
     * (gleiche Tage bleiben als Zeile erhalten, überzählige entfallen, fehlende entstehen). Tage übernommener oder abgesagter
     * Termine bleiben frei von neuen Terminen. Bei „dieser und folgende“ mitten in der Serie wird sie dort geteilt.
     */
    private fun updateSeriesRange(
        target: PlannedService, plan: AssistancePlan, clientId: Long, request: PlannedServiceUpdateRequest, content: Content
    ): PlannedServiceUpdateResult {
        val series = target.series ?: return PlannedServiceUpdateResult.NotFound
        val all = request.scope == PlannedServiceScope.ALL
        val firstDate = if (all) series.seriesStart else target.plannedDate
        val until = when (request.recurrenceType) {
            PlannedServiceRecurrenceType.NONE -> firstDate
            else -> request.seriesUntil ?: return PlannedServiceUpdateResult.InvalidSeries
        }
        if (until.isBefore(firstDate)) return PlannedServiceUpdateResult.InvalidSeries
        if (firstDate.isBefore(plan.start) || until.isAfter(plan.end)) return PlannedServiceUpdateResult.OutsideAssistancePlan

        val generated = PlannedServiceRecurrence.expand(request.recurrenceType, request.intervalCount, request.weekdays, firstDate, until)
        if (generated.size > PlannedServiceRecurrence.MAX_OCCURRENCES) {
            return PlannedServiceUpdateResult.TooManyOccurrences(PlannedServiceRecurrence.MAX_OCCURRENCES)
        }
        if (generated.isEmpty()) return PlannedServiceUpdateResult.InvalidSeries

        val inRange = occurrencesInScope(target, request.scope)
        val blockedDates = inRange.filter { it.status != PlannedServiceStatus.OPEN }.map { it.plannedDate }.toSet()
        val replaceable = inRange.filter { it.status == PlannedServiceStatus.OPEN }
        val newDates = generated.filter { it !in blockedDates }

        val conflicts = findOverlappingDates(clientId, newDates, request.startTime, request.endTime, replaceable.map { it.id }.toSet())
        if (conflicts.isNotEmpty()) return PlannedServiceUpdateResult.Overlap(conflicts)

        val rule = Rule(request.recurrenceType, request.intervalCount, request.weekdays, request.startTime, request.endTime)
        val targetSeries = if (!all && firstDate.isAfter(series.seriesStart)) {
            series.seriesUntil = firstDate.minusDays(1)
            seriesRepository.save(series)
            seriesRepository.save(newSeries(plan, rule, firstDate, until))
        } else {
            applyRule(series, rule, firstDate, until)
            seriesRepository.save(series)
        }

        val reusable = replaceable.groupBy { it.plannedDate }
        val reused = newDates.mapNotNull { reusable[it]?.first() }.toSet()
        plannedServiceRepository.deleteAll(replaceable.filter { it !in reused })
        val saved = plannedServiceRepository.saveAll(newDates.map { date ->
            fill(reusable[date]?.first() ?: PlannedService(), targetSeries, plan, date, rule, content)
        }).toList()

        val first = saved.firstOrNull()?.let(::stamp) ?: stamp(target)
        writeAudit(
            targetSeries.id, null, PlannedServiceAuditAction.UPDATE, request.title, first, saved.lastOrNull()?.let(::stamp) ?: first, saved.size
        )
        return PlannedServiceUpdateResult.Success(PlannedServiceSeriesResponse(targetSeries.id, saved.map(PlannedServiceResponse::from)))
    }

    private fun occurrencesInScope(target: PlannedService, scope: PlannedServiceScope): List<PlannedService> {
        if (scope == PlannedServiceScope.THIS) return listOf(target)
        val all = plannedServiceRepository.findAllBySeriesIdOrderByStart(seriesIdOf(target))
        return if (scope == PlannedServiceScope.ALL) all else all.filter { !it.plannedDate.isBefore(target.plannedDate) }
    }

    private fun newSeries(plan: AssistancePlan, rule: Rule, first: LocalDate, until: LocalDate) =
        applyRule(PlannedServiceSeries(assistancePlan = plan), rule, first, until)

    private fun applyRule(series: PlannedServiceSeries, rule: Rule, first: LocalDate, until: LocalDate): PlannedServiceSeries {
        series.recurrenceType = rule.type
        series.intervalCount = rule.intervalCount
        series.weekdaysMask = if (rule.type == PlannedServiceRecurrenceType.WEEKLY) {
            PlannedServiceRecurrence.weekdaysToMask(rule.weekdays.ifEmpty { setOf(first.dayOfWeek) })
        } else 0
        series.seriesStart = first
        series.seriesUntil = until
        series.startTime = rule.startTime
        series.endTime = rule.endTime
        return series
    }

    private fun fill(
        entity: PlannedService, series: PlannedServiceSeries, plan: AssistancePlan, date: LocalDate, rule: Rule, content: Content
    ): PlannedService {
        entity.series = series
        entity.assistancePlan = plan
        entity.client = plan.client
        entity.institution = plan.institution
        entity.plannedDate = date
        entity.start = rule.startTime?.let { date.atTime(it) }
        entity.end = rule.endTime?.let { date.atTime(it) }
        entity.title = content.title
        entity.content = content.content
        entity.groupService = content.groupService
        entity.hourType = content.references.hourType
        entity.assignedEmployee = content.references.assignee
        entity.goals.clear()
        entity.goals.addAll(content.references.goals)
        entity.categories.clear()
        entity.categories.addAll(content.references.categories)
        return entity
    }

    private fun resolveReferences(
        plan: AssistancePlan,
        institutionId: Long,
        hourTypeId: Long?,
        assignedEmployeeId: Long?,
        goalReferences: List<IdReferenceRequest>,
        categoryReferences: List<IdReferenceRequest>
    ): ReferenceLookup {
        val hourType = hourTypeId?.let {
            val found = hourTypeService.getEntityById(it) ?: return ReferenceLookup.Failed(ReferenceError.HOUR_TYPE_NOT_FOUND)
            if (!plan.containsHourType(found.id)) {
                return ReferenceLookup.Failed(ReferenceError.HOUR_TYPE_NOT_IN_PLAN)
            }
            found
        }
        val assignee = assignedEmployeeId?.let {
            val found = employeeService.getEntityById(it) ?: return ReferenceLookup.Failed(ReferenceError.EMPLOYEE_NOT_FOUND)
            if (!accessService.getWriteRightsInstitutionIds(it).contains(institutionId)) {
                return ReferenceLookup.Failed(ReferenceError.EMPLOYEE_WITHOUT_WRITE_RIGHT)
            }
            found
        }
        val goals = goalReferences.map { it.id }.distinct()
            .map { goalService.getEntityById(it) ?: return ReferenceLookup.Failed(ReferenceError.GOAL_NOT_FOUND) }
            .toSet()
        val categoryIds = categoryReferences.map { it.id }.distinct()
        val categories = categoryTemplateService.getAllCategoryEntitiesByIds(categoryIds)
        if (categories.size != categoryIds.size) return ReferenceLookup.Failed(ReferenceError.CATEGORY_NOT_FOUND)
        return ReferenceLookup.Found(References(hourType, assignee, goals, categories))
    }

    private fun ReferenceError.toCreateResult(): PlannedServiceCreateResult = when (this) {
        ReferenceError.HOUR_TYPE_NOT_FOUND -> PlannedServiceCreateResult.HourTypeNotFound
        ReferenceError.HOUR_TYPE_NOT_IN_PLAN -> PlannedServiceCreateResult.HourTypeNotInAssistancePlan
        ReferenceError.EMPLOYEE_NOT_FOUND -> PlannedServiceCreateResult.EmployeeNotFound
        ReferenceError.EMPLOYEE_WITHOUT_WRITE_RIGHT -> PlannedServiceCreateResult.EmployeeWithoutWriteRight
        ReferenceError.GOAL_NOT_FOUND -> PlannedServiceCreateResult.GoalNotFound
        ReferenceError.CATEGORY_NOT_FOUND -> PlannedServiceCreateResult.CategoryNotFound
    }

    private fun ReferenceError.toUpdateResult(): PlannedServiceUpdateResult = when (this) {
        ReferenceError.HOUR_TYPE_NOT_FOUND -> PlannedServiceUpdateResult.HourTypeNotFound
        ReferenceError.HOUR_TYPE_NOT_IN_PLAN -> PlannedServiceUpdateResult.HourTypeNotInAssistancePlan
        ReferenceError.EMPLOYEE_NOT_FOUND -> PlannedServiceUpdateResult.EmployeeNotFound
        ReferenceError.EMPLOYEE_WITHOUT_WRITE_RIGHT -> PlannedServiceUpdateResult.EmployeeWithoutWriteRight
        ReferenceError.GOAL_NOT_FOUND -> PlannedServiceUpdateResult.GoalNotFound
        ReferenceError.CATEGORY_NOT_FOUND -> PlannedServiceUpdateResult.CategoryNotFound
    }

    /** Termintage (aufsteigend), an denen die Zeit mit einem bestehenden, nicht abgesagten Termin der Klient:in kollidiert. */
    private fun findOverlappingDates(
        clientId: Long, dates: List<LocalDate>, startTime: LocalTime?, endTime: LocalTime?, excludedIds: Set<Long>
    ): List<LocalDate> {
        // Termine ohne Uhrzeit haben keinen Zeitraum und blockieren nichts.
        if (dates.isEmpty() || startTime == null || endTime == null) return emptyList()
        val slots = plannedServiceRepository.findTimeSlotsByClientIdInWindow(
            clientId, dates.first().atTime(startTime), dates.last().atTime(endTime)
        ).filter { it.id !in excludedIds }
        if (slots.isEmpty()) return emptyList()
        return dates.filter { date ->
            val start = date.atTime(startTime)
            val end = date.atTime(endTime)
            slots.any { it.start < end && it.end > start }
        }
    }

    private fun overlapsExisting(clientId: Long, planned: PlannedService): Boolean =
        findOverlappingDates(clientId, listOf(planned.plannedDate), planned.start?.toLocalTime(), planned.end?.toLocalTime(), emptySet()).isNotEmpty()

    /** Uhrzeit ist optional, aber nur als Paar; mit Uhrzeit muss der Beginn vor dem Ende liegen. */
    private fun validTimes(start: LocalTime?, end: LocalTime?): Boolean =
        (start == null && end == null) || (start != null && end != null && start.isBefore(end))

    /** Zeitstempel für den Verlauf: Beginn, ohne Uhrzeit der Anfang des Tages. */
    private fun stamp(planned: PlannedService): LocalDateTime = planned.start ?: planned.plannedDate.atStartOfDay()

    private fun institutionIdOf(entity: PlannedService): Long = entity.institution?.id ?: 0

    private fun seriesIdOf(entity: PlannedService): Long = entity.series?.id ?: 0

    private fun writeAudit(
        seriesId: Long, plannedServiceId: Long?, action: PlannedServiceAuditAction, title: String,
        firstStart: LocalDateTime, lastStart: LocalDateTime, count: Int
    ) {
        auditLogRepository.save(
            PlannedServiceAuditLog(
                seriesId = seriesId,
                plannedServiceId = plannedServiceId,
                action = action,
                changedAt = LocalDateTime.now(clock),
                actor = auditActorService.currentActor(),
                title = title,
                firstStart = firstStart,
                lastStart = lastStart,
                occurrenceCount = count
            )
        )
    }
}
