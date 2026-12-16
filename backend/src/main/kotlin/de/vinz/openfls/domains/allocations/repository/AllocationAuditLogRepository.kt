package de.vinz.openfls.domains.allocations.repository

import de.vinz.openfls.domains.allocations.entity.AllocationAuditLog
import org.springframework.data.repository.CrudRepository

interface AllocationAuditLogRepository : CrudRepository<AllocationAuditLog, Long> {
    fun findAllByAssistancePlanIdOrderByChangedAtDescIdDesc(assistancePlanId: Long): List<AllocationAuditLog>
}
