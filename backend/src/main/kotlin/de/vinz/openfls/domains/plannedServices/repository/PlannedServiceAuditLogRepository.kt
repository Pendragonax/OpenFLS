package de.vinz.openfls.domains.plannedServices.repository

import de.vinz.openfls.domains.plannedServices.entity.PlannedServiceAuditLog
import org.springframework.data.repository.CrudRepository

interface PlannedServiceAuditLogRepository : CrudRepository<PlannedServiceAuditLog, Long>
