package de.vinz.openfls.domains.allocations.dto

import de.vinz.openfls.domains.allocations.entity.AllocationAuditAction
import de.vinz.openfls.domains.allocations.entity.AllocationAuditLog
import java.time.LocalDate
import java.time.LocalDateTime

data class AllocationAuditLogResponse(
    val id: Long,
    val action: AllocationAuditAction,
    val validFrom: LocalDate,
    val employeeName: String,
    val beforePercent: Int?,
    val afterPercent: Int?,
    val changedAt: LocalDateTime,
    val actor: String
) {
    companion object {
        fun from(log: AllocationAuditLog) = AllocationAuditLogResponse(
            log.id, log.action, log.validFrom, log.employeeName, log.beforePercent, log.afterPercent, log.changedAt, log.actor
        )
    }
}

sealed class AllocationHistoryResult {
    data class Success(val entries: List<AllocationAuditLogResponse>) : AllocationHistoryResult()
    data object PlanNotFound : AllocationHistoryResult()
    data object Forbidden : AllocationHistoryResult()
}
