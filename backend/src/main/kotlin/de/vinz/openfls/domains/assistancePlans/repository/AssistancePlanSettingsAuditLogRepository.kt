package de.vinz.openfls.domains.assistancePlans.repository

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanSettingsAuditLog
import org.springframework.data.repository.CrudRepository

interface AssistancePlanSettingsAuditLogRepository : CrudRepository<AssistancePlanSettingsAuditLog, Long>
