package de.vinz.openfls.domains.plannedServices.service

import de.vinz.openfls.domains.clients.service.ClientService
import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.permissions.service.AccessService
import de.vinz.openfls.domains.plannedServices.PlannedServiceStatus
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCalendarDto
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCalendarItemResponse
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCalendarResponse
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCalendarResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCalendarServiceResponse
import de.vinz.openfls.domains.plannedServices.repository.PlannedServiceRepository
import de.vinz.openfls.domains.services.dto.ServicePlanningCalendarDto
import de.vinz.openfls.domains.services.service.ServiceService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.temporal.TemporalAdjusters

/**
 * Wochenkalender der Planung in vier Sichten (angemeldete Person, Klient:in, Mitarbeiter:in, Bereich). Geplante Termine sieht nur,
 * wer im Bereich Schreibrecht hat; erfasste Leistungen folgen der üblichen Sichtbarkeit (Admin, eigene, lesbare Bereiche).
 * Kalender anderer Mitarbeitender und der ganze Bereich sind der Leitung dieses Bereichs und Admins vorbehalten; alle anderen
 * sehen den eigenen Kalender und die Kalender der Klient:innen ihrer Bereiche. Es werden nur Zeit, Titel und Beteiligte
 * geliefert, nie der Inhalt.
 */
@Service
class PlannedServiceCalendarService(
    private val plannedServiceRepository: PlannedServiceRepository,
    private val serviceService: ServiceService,
    private val clientService: ClientService,
    private val employeeService: EmployeeService,
    private val accessService: AccessService,
    private val clock: Clock
) {

    /** Sidebar: alle geplanten Termine der Bereiche mit Schreibrecht, rechts die eigenen Leistungen. */
    @Transactional(readOnly = true)
    fun getMyWeek(date: LocalDate): PlannedServiceCalendarResult {
        val (from, until) = weekBounds(date)
        val me = accessService.getId()
        val planned = plannedServiceRepository.findCalendarByInstitutionIds(writableInstitutionIds(), false, from.toLocalDate(), until.toLocalDate())
        val services = serviceService.getPlanningCalendarServicesByEmployeeId(me, me, readableInstitutionIds(), accessService.isAdmin(), from, until)
        return PlannedServiceCalendarResult.Success(response(date, planned, services))
    }

    @Transactional(readOnly = true)
    fun getClientWeek(clientId: Long, date: LocalDate): PlannedServiceCalendarResult {
        if (clientService.getEntityById(clientId) == null) return PlannedServiceCalendarResult.NotFound
        val (from, until) = weekBounds(date)
        val planned = plannedServiceRepository.findCalendarByClientId(clientId, writableInstitutionIds(), true, from.toLocalDate(), until.toLocalDate())
        val services = serviceService.getPlanningCalendarServicesByClientId(
            clientId, accessService.getId(), readableInstitutionIds(), accessService.isAdmin(), from, until
        )
        return PlannedServiceCalendarResult.Success(response(date, planned, services))
    }

    /**
     * Geplant: Termine, bei denen die Person eingetragen ist oder die sie übernommen hat. Fremde Personen sehen nur Leitung und Admin,
     * und zwar nur, was in Bereichen liegt, die sie leiten (Admin: alle); Schreib- oder Leserechte in anderen Bereichen reichen dafür nicht.
     */
    @Transactional(readOnly = true)
    fun getEmployeeWeek(employeeId: Long, date: LocalDate): PlannedServiceCalendarResult {
        if (employeeService.getEntityById(employeeId) == null) return PlannedServiceCalendarResult.NotFound
        val viewerId = accessService.getId()
        if (employeeId != viewerId && !accessService.canReadEmployee(employeeId)) return PlannedServiceCalendarResult.Forbidden
        val (from, until) = weekBounds(date)
        val ownCalendar = employeeId == viewerId
        val planned = plannedServiceRepository.findCalendarByEmployeeId(
            employeeId, if (ownCalendar) writableInstitutionIds() else leadingInstitutionIds(), false, from.toLocalDate(), until.toLocalDate()
        )
        val services = serviceService.getPlanningCalendarServicesByEmployeeId(
            employeeId, viewerId, if (ownCalendar) readableInstitutionIds() else leadingInstitutionIds(), accessService.isAdmin(), from, until
        )
        return PlannedServiceCalendarResult.Success(response(date, planned, services))
    }

    /** Alle geplanten Termine und Leistungen des Bereichs (also die Kalender aller Mitarbeitenden); verlangt die Leitung des Bereichs oder Admin. */
    @Transactional(readOnly = true)
    fun getInstitutionWeek(institutionId: Long, date: LocalDate): PlannedServiceCalendarResult {
        if (!accessService.isLeader(institutionId)) return PlannedServiceCalendarResult.Forbidden
        val (from, until) = weekBounds(date)
        val planned = plannedServiceRepository.findCalendarByInstitutionIds(listOf(institutionId), false, from.toLocalDate(), until.toLocalDate())
        val services = serviceService.getPlanningCalendarServicesByInstitutionId(institutionId, from, until)
        return PlannedServiceCalendarResult.Success(response(date, planned, services))
    }

    private fun writableInstitutionIds(): List<Long> {
        val ids = if (accessService.isAdmin()) accessService.getReadRightsInstitutionIds()
        else accessService.getWriteRightsInstitutionIds(accessService.getId())
        return ids.ifEmpty { listOf(-1L) }
    }

    private fun leadingInstitutionIds(): List<Long> {
        val ids = if (accessService.isAdmin()) accessService.getReadRightsInstitutionIds() else accessService.getLeadingInstitutionIds()
        return ids.ifEmpty { listOf(-1L) }
    }

    private fun readableInstitutionIds(): List<Long> = accessService.getReadRightsInstitutionIds()

    private fun weekBounds(date: LocalDate): Pair<LocalDateTime, LocalDateTime> {
        val monday = date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
        return monday.atStartOfDay() to monday.plusDays(7).atStartOfDay()
    }

    private fun response(
        date: LocalDate, planned: List<PlannedServiceCalendarDto>, services: List<ServicePlanningCalendarDto>
    ): PlannedServiceCalendarResponse {
        val monday = date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
        val now = LocalDateTime.now(clock)
        val links = if (services.isEmpty()) emptyMap() else
            plannedServiceRepository.findLinksByTakenOverServiceIds(services.map { it.id }).associate { it.serviceId to it.plannedServiceId }
        return PlannedServiceCalendarResponse(
            weekStart = monday,
            weekEnd = monday.plusDays(6),
            plannedServices = planned.map { item ->
                PlannedServiceCalendarItemResponse(
                    id = item.id, seriesId = item.seriesId, date = item.date, start = item.start, end = item.end, status = item.status,
                    missed = item.status == PlannedServiceStatus.OPEN && (item.end?.isBefore(now) ?: item.date.isBefore(now.toLocalDate())),
                    title = item.title, clientId = item.clientId, clientName = name(item.clientFirstName, item.clientLastName),
                    assistancePlanId = item.assistancePlanId, institutionId = item.institutionId,
                    assignedEmployeeId = item.assignedEmployeeId,
                    assignedEmployeeName = item.assignedEmployeeId?.let { name(item.assignedEmployeeFirstname, item.assignedEmployeeLastname) },
                    takenOverServiceId = item.takenOverServiceId,
                    takenOverByEmployeeId = item.takenOverByEmployeeId,
                    takenOverByEmployeeName = item.takenOverByEmployeeId?.let {
                        name(item.takenOverByEmployeeFirstname, item.takenOverByEmployeeLastname)
                    }
                )
            },
            services = services.map { item ->
                PlannedServiceCalendarServiceResponse(
                    id = item.id, start = item.start, end = item.end, title = item.title, clientId = item.clientId,
                    clientName = name(item.clientFirstName, item.clientLastName), assistancePlanId = item.assistancePlanId,
                    institutionId = item.institutionId, employeeId = item.employeeId,
                    employeeName = name(item.employeeFirstname, item.employeeLastname), plannedServiceId = links[item.id]
                )
            }
        )
    }

    private fun name(first: String?, last: String?): String = listOfNotNull(first, last).joinToString(" ").trim()
}
