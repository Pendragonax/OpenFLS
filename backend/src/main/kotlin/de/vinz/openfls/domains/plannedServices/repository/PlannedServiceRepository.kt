package de.vinz.openfls.domains.plannedServices.repository

import de.vinz.openfls.domains.plannedServices.PlannedServiceStatus
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCalendarDto
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceOpenSlotDto
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceServiceLinkDto
import de.vinz.openfls.domains.plannedServices.entity.PlannedService
import de.vinz.openfls.domains.plannedServices.projection.PlannedServiceTimeSlotProjection
import jakarta.persistence.LockModeType
import org.springframework.data.jpa.repository.Lock
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.CrudRepository
import org.springframework.data.repository.query.Param
import java.time.LocalDate
import java.time.LocalDateTime

interface PlannedServiceRepository : CrudRepository<PlannedService, Long> {

    /** Nicht abgesagte Termine der Klient:in (über alle Hilfepläne), die sich mit dem Fenster berühren. */
    @Query(
        "SELECT p.id AS id, p.start AS start, p.end AS end FROM PlannedService p " +
                "WHERE p.client.id = :clientId AND p.status <> :excluded AND p.start < :until AND p.end > :from"
    )
    fun findTimeSlotsByClientIdInWindow(
        @Param("clientId") clientId: Long,
        @Param("from") from: LocalDateTime,
        @Param("until") until: LocalDateTime,
        @Param("excluded") excluded: PlannedServiceStatus = PlannedServiceStatus.CANCELLED
    ): List<PlannedServiceTimeSlotProjection>

    @Query("SELECT p FROM PlannedService p WHERE p.series.id = :seriesId ORDER BY p.plannedDate, p.start")
    fun findAllBySeriesIdOrderByStart(@Param("seriesId") seriesId: Long): List<PlannedService>

    /** Sperrt die Zeile, damit zwei gleichzeitige Übernahmen nacheinander laufen und die zweite den Status TAKEN_OVER sieht. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM PlannedService p WHERE p.id = :id")
    fun findByIdForUpdate(@Param("id") id: Long): PlannedService?

    @Query("SELECT p FROM PlannedService p WHERE p.takenOverService.id = :serviceId")
    fun findByTakenOverServiceId(@Param("serviceId") serviceId: Long): PlannedService?

    @Query(
        """
        SELECT new de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCalendarDto(
            p.id, p.series.id, p.plannedDate, p.start, p.end, p.status, p.title, c.id, c.firstName, c.lastName, p.assistancePlan.id, i.id,
            ae.id, ae.firstname, ae.lastname, ts.id, te.id, te.firstname, te.lastname)
        FROM PlannedService p
        JOIN p.client c
        JOIN p.institution i
        LEFT JOIN p.assignedEmployee ae
        LEFT JOIN p.takenOverService ts
        LEFT JOIN ts.employee te
        WHERE p.plannedDate >= :from AND p.plannedDate < :until AND i.id IN :institutionIds
        AND (:includeArchived = true OR c.archived = false)
        
        ORDER BY p.plannedDate ASC, p.start ASC, p.id ASC
        """
    )
    fun findCalendarByInstitutionIds(

        @Param("institutionIds") institutionIds: List<Long>,
        @Param("includeArchived") includeArchived: Boolean,
        @Param("from") from: LocalDate,
        @Param("until") until: LocalDate
    ): List<PlannedServiceCalendarDto>

    @Query(
        """
        SELECT new de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCalendarDto(
            p.id, p.series.id, p.plannedDate, p.start, p.end, p.status, p.title, c.id, c.firstName, c.lastName, p.assistancePlan.id, i.id,
            ae.id, ae.firstname, ae.lastname, ts.id, te.id, te.firstname, te.lastname)
        FROM PlannedService p
        JOIN p.client c
        JOIN p.institution i
        LEFT JOIN p.assignedEmployee ae
        LEFT JOIN p.takenOverService ts
        LEFT JOIN ts.employee te
        WHERE p.plannedDate >= :from AND p.plannedDate < :until AND i.id IN :institutionIds
        AND (:includeArchived = true OR c.archived = false)
        AND c.id = :clientId
        ORDER BY p.plannedDate ASC, p.start ASC, p.id ASC
        """
    )
    fun findCalendarByClientId(
        @Param("clientId") clientId: Long,
        @Param("institutionIds") institutionIds: List<Long>,
        @Param("includeArchived") includeArchived: Boolean,
        @Param("from") from: LocalDate,
        @Param("until") until: LocalDate
    ): List<PlannedServiceCalendarDto>

    @Query(
        """
        SELECT new de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCalendarDto(
            p.id, p.series.id, p.plannedDate, p.start, p.end, p.status, p.title, c.id, c.firstName, c.lastName, p.assistancePlan.id, i.id,
            ae.id, ae.firstname, ae.lastname, ts.id, te.id, te.firstname, te.lastname)
        FROM PlannedService p
        JOIN p.client c
        JOIN p.institution i
        LEFT JOIN p.assignedEmployee ae
        LEFT JOIN p.takenOverService ts
        LEFT JOIN ts.employee te
        WHERE p.plannedDate >= :from AND p.plannedDate < :until AND i.id IN :institutionIds
        AND (:includeArchived = true OR c.archived = false)
        AND (ae.id = :employeeId OR te.id = :employeeId)
        ORDER BY p.plannedDate ASC, p.start ASC, p.id ASC
        """
    )
    fun findCalendarByEmployeeId(
        @Param("employeeId") employeeId: Long,
        @Param("institutionIds") institutionIds: List<Long>,
        @Param("includeArchived") includeArchived: Boolean,
        @Param("from") from: LocalDate,
        @Param("until") until: LocalDate
    ): List<PlannedServiceCalendarDto>

    @Query(
        """
        SELECT new de.vinz.openfls.domains.plannedServices.dto.PlannedServiceOpenSlotDto(
            p.assistancePlan.id, ae.id, p.plannedDate, p.start, p.end)
        FROM PlannedService p
        LEFT JOIN p.assignedEmployee ae
        WHERE p.assistancePlan.id IN :assistancePlanIds AND p.status = :status
        AND p.plannedDate >= :from AND p.plannedDate <= :until
        """
    )
    fun findOpenSlotsByAssistancePlanIdsAndPlannedDateBetween(
        @Param("assistancePlanIds") assistancePlanIds: List<Long>,
        @Param("from") from: LocalDate,
        @Param("until") until: LocalDate,
        @Param("status") status: PlannedServiceStatus = PlannedServiceStatus.OPEN
    ): List<PlannedServiceOpenSlotDto>

    @Query(
        "SELECT new de.vinz.openfls.domains.plannedServices.dto.PlannedServiceServiceLinkDto(p.takenOverService.id, p.id) " +
                "FROM PlannedService p WHERE p.takenOverService.id IN :serviceIds"
    )
    fun findLinksByTakenOverServiceIds(@Param("serviceIds") serviceIds: List<Long>): List<PlannedServiceServiceLinkDto>
}
