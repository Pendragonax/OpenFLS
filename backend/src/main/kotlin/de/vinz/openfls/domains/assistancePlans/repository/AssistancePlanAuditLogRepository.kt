package de.vinz.openfls.domains.assistancePlans.repository

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanAuditLog
import org.springframework.data.repository.CrudRepository

interface AssistancePlanAuditLogRepository : CrudRepository<AssistancePlanAuditLog, Long> {
    fun findAllByAssistancePlanIdOrderByChangedAtDescIdDesc(assistancePlanId: Long): List<AssistancePlanAuditLog>
}
