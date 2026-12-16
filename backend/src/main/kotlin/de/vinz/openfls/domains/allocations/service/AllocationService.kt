package de.vinz.openfls.domains.allocations.service

import de.vinz.openfls.architecture.InternalEntityApi
import de.vinz.openfls.common.audit.AuditActorService
import de.vinz.openfls.domains.allocations.dto.AllocationAuditLogResponse
import de.vinz.openfls.domains.allocations.dto.AllocationDeleteResult
import de.vinz.openfls.domains.allocations.dto.AllocationHistoryResult
import de.vinz.openfls.domains.allocations.dto.AllocationSaveRequest
import de.vinz.openfls.domains.allocations.dto.AllocationSaveResult
import de.vinz.openfls.domains.allocations.dto.AllocationSetResponse
import de.vinz.openfls.domains.allocations.dto.AllocationShareResponse
import de.vinz.openfls.domains.allocations.entity.AllocationAuditAction
import de.vinz.openfls.domains.allocations.entity.AllocationAuditLog
import de.vinz.openfls.domains.allocations.entity.AllocationSet
import de.vinz.openfls.domains.allocations.entity.AllocationShare
import de.vinz.openfls.domains.allocations.repository.AllocationAuditLogRepository
import de.vinz.openfls.domains.allocations.repository.AllocationSetRepository
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanService
import de.vinz.openfls.domains.contingents.service.ContingentService
import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.institutions.service.InstitutionService
import de.vinz.openfls.domains.permissions.service.AccessService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.time.LocalDate
import java.time.LocalDateTime

/** Speichert Zuteilungsstände (Anteile eines Hilfeplans je Mitarbeiter:in) samt Verlauf. */
@Service
class AllocationService(
    private val allocationSetRepository: AllocationSetRepository,
    private val auditLogRepository: AllocationAuditLogRepository,
    private val assistancePlanService: AssistancePlanService,
    private val institutionService: InstitutionService,
    private val contingentService: ContingentService,
    private val employeeService: EmployeeService,
    private val accessService: AccessService,
    private val auditActorService: AuditActorService,
    private val clock: Clock
) {

    /**
     * Legt den Zuteilungsstand ab `validFrom` an; ein Stand mit gleichem Beginn wird ersetzt. Die Prozente müssen genau 100
     * ergeben, die Personen ein heute oder später gültiges Kontingent im Bereich des Plans haben und dürfen nicht archiviert sein.
     */
    @Transactional
    fun save(assistancePlanId: Long, request: AllocationSaveRequest): AllocationSaveResult {
        val plan = assistancePlanService.getEntityById(assistancePlanId) ?: return AllocationSaveResult.PlanNotFound
        val institutionId = plan.institution?.id ?: return AllocationSaveResult.PlanNotFound
        if (!accessService.isLeader(institutionId)) return AllocationSaveResult.Forbidden
        val settings = institutionService.getAllocationSettingsById(institutionId) ?: return AllocationSaveResult.PlanNotFound
        if (!settings.enabled) return AllocationSaveResult.Disabled

        val today = LocalDate.now(clock)
        if (plan.client?.archived == true) return AllocationSaveResult.PlanNotEditable
        val validFrom = request.validFrom ?: return AllocationSaveResult.DateOutsidePlan
        if (validFrom.isBefore(plan.start) || validFrom.isAfter(plan.end)) return AllocationSaveResult.DateOutsidePlan

        val requested = request.shares
        if (requested.any { it.percent !in 1..100 }) return AllocationSaveResult.InvalidPercent
        if (requested.map { it.employeeId }.toSet().size != requested.size) return AllocationSaveResult.DuplicateEmployee
        val sum = requested.sumOf { it.percent }
        if (sum != 100) return AllocationSaveResult.SumNot100(sum)

        val sets = allocationSetRepository.findAllByAssistancePlanIds(listOf(plan.id))
        val existing = sets.firstOrNull { it.validFrom == validFrom }
        // Beim Ändern eines bestehenden Stands bleiben unveränderte Anteile gültig, auch wenn die Person inzwischen kein Kontingent mehr hat.
        val unchanged = existing?.shares?.associate { it.employeeId to it.percent }.orEmpty()
        val eligibleEmployeeIds = contingentService.getAllEntitiesByInstitutionId(institutionId)
            .filter { AllocationCalculation.isEligible(it.start, it.end, plan.start, plan.end, today) }
            .mapNotNull { it.employee?.id }
            .toSet()
        val notEligible = requested.filter { it.employeeId !in eligibleEmployeeIds && unchanged[it.employeeId] != it.percent }.map { it.employeeId }
        if (notEligible.isNotEmpty()) return AllocationSaveResult.EmployeeNotEligible(notEligible)

        val previous = existing ?: sets.lastOrNull { it.validFrom.isBefore(validFrom) }
        val before = previous?.shares?.associate { it.employeeId to it.percent } ?: emptyMap()
        val after = requested.associate { it.employeeId to it.percent }

        val target = existing ?: AllocationSet(assistancePlanId = plan.id, validFrom = validFrom)
        // Bestehende Anteile werden angepasst statt ersetzt, damit die Eindeutigkeit (Stand, Person) nie verletzt wird.
        target.shares.removeIf { it.employeeId !in after }
        target.shares.forEach { share -> after[share.employeeId]?.let { share.percent = it } }
        val present = target.shares.map { it.employeeId }.toSet()
        after.filterKeys { it !in present }.forEach { (employeeId, percent) ->
            target.shares.add(AllocationShare(allocationSet = target, employeeId = employeeId, percent = percent))
        }
        val saved = allocationSetRepository.save(target)

        writeAudit(plan.id, validFrom, before, after)
        return AllocationSaveResult.Success(toResponse(saved.assistancePlanId, saved.validFrom, after))
    }

    /** Entfernt den Stand mit Beginn `validFrom`; der davor geltende Stand gilt dann weiter. Jeder Anteil wird im Verlauf als entfernt vermerkt. */
    @Transactional
    fun delete(assistancePlanId: Long, validFrom: LocalDate): AllocationDeleteResult {
        val plan = assistancePlanService.getEntityById(assistancePlanId) ?: return AllocationDeleteResult.PlanNotFound
        val institutionId = plan.institution?.id ?: return AllocationDeleteResult.PlanNotFound
        if (!accessService.isLeader(institutionId)) return AllocationDeleteResult.Forbidden
        val settings = institutionService.getAllocationSettingsById(institutionId) ?: return AllocationDeleteResult.PlanNotFound
        if (!settings.enabled) return AllocationDeleteResult.Disabled
        if (plan.client?.archived == true) return AllocationDeleteResult.PlanNotEditable

        val target = allocationSetRepository.findAllByAssistancePlanIds(listOf(plan.id)).firstOrNull { it.validFrom == validFrom }
            ?: return AllocationDeleteResult.StandNotFound
        val before = target.shares.associate { it.employeeId to it.percent }
        allocationSetRepository.delete(target)
        writeAudit(plan.id, validFrom, before, emptyMap())
        return AllocationDeleteResult.Success
    }

    @Transactional(readOnly = true)
    fun getAuditHistoryByAssistancePlanId(assistancePlanId: Long): AllocationHistoryResult {
        val plan = assistancePlanService.getEntityById(assistancePlanId) ?: return AllocationHistoryResult.PlanNotFound
        val institutionId = plan.institution?.id ?: return AllocationHistoryResult.PlanNotFound
        if (!accessService.isLeader(institutionId)) return AllocationHistoryResult.Forbidden
        return AllocationHistoryResult.Success(
            auditLogRepository.findAllByAssistancePlanIdOrderByChangedAtDescIdDesc(assistancePlanId)
                .map(AllocationAuditLogResponse::from)
        )
    }

    /** Alle Stände der Pläne, nach Beginn aufsteigend; ohne Rechteprüfung. */
    @InternalEntityApi
    @Transactional(readOnly = true)
    fun getAllEntitiesByAssistancePlanIds(assistancePlanIds: List<Long>): List<AllocationSet> {
        if (assistancePlanIds.isEmpty()) return emptyList()
        return allocationSetRepository.findAllByAssistancePlanIds(assistancePlanIds)
    }

    /** Alle Stände aller Pläne, in denen die Person je einen Anteil hatte; ohne Rechteprüfung. */
    @InternalEntityApi
    @Transactional(readOnly = true)
    fun getAllEntitiesByEmployeeId(employeeId: Long): List<AllocationSet> =
        getAllEntitiesByAssistancePlanIds(allocationSetRepository.findAssistancePlanIdsByEmployeeId(employeeId))

    private fun toResponse(assistancePlanId: Long, validFrom: LocalDate, percentByEmployeeId: Map<Long, Int>) =
        AllocationSetResponse(
            assistancePlanId = assistancePlanId,
            validFrom = validFrom,
            shares = percentByEmployeeId.map { (employeeId, percent) ->
                val name = employeeService.getEmployeeNameById(employeeId, true)
                AllocationShareResponse(employeeId, name?.firstName.orEmpty(), name?.lastName.orEmpty(), percent)
            }.sortedWith(compareBy({ it.employeeLastName.lowercase() }, { it.employeeFirstName.lowercase() }))
        )

    private fun writeAudit(assistancePlanId: Long, validFrom: LocalDate, before: Map<Long, Int>, after: Map<Long, Int>) {
        val changed = (before.keys + after.keys).filter { before[it] != after[it] }
        if (changed.isEmpty()) return
        val actor = auditActorService.currentActor()
        val now = LocalDateTime.now(clock)
        auditLogRepository.saveAll(changed.map { employeeId ->
            val name = employeeService.getEmployeeNameById(employeeId, true)
            AllocationAuditLog(
                assistancePlanId = assistancePlanId,
                action = when {
                    before[employeeId] == null -> AllocationAuditAction.ADDED
                    after[employeeId] == null -> AllocationAuditAction.REMOVED
                    else -> AllocationAuditAction.CHANGED
                },
                validFrom = validFrom,
                employeeName = "${name?.firstName.orEmpty()} ${name?.lastName.orEmpty()}".trim().take(255),
                beforePercent = before[employeeId],
                afterPercent = after[employeeId],
                changedAt = now,
                actor = actor
            )
        })
    }
}
