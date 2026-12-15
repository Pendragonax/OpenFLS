package de.vinz.openfls.domains.assistancePlans.dto

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanAuditAction
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanAuditLog
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanAuditSubject
import java.time.LocalDateTime

data class AssistancePlanAuditLogResponse(
    val id: Long,
    val action: AssistancePlanAuditAction,
    val subject: AssistancePlanAuditSubject,
    val subjectLabel: String?,
    val field: String?,
    val beforeValue: String?,
    val afterValue: String?,
    val changedAt: LocalDateTime,
    val actor: String
) {
    companion object {
        fun from(log: AssistancePlanAuditLog) = AssistancePlanAuditLogResponse(
            log.id, log.action, log.subject, log.subjectLabel, log.field, log.beforeValue, log.afterValue, log.changedAt, log.actor
        )
    }
}
