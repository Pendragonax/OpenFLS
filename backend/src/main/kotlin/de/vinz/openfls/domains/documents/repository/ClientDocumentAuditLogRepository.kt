package de.vinz.openfls.domains.documents.repository

import de.vinz.openfls.domains.documents.entity.ClientDocumentAuditLog
import org.springframework.data.jpa.repository.JpaRepository

interface ClientDocumentAuditLogRepository : JpaRepository<ClientDocumentAuditLog, Long>
