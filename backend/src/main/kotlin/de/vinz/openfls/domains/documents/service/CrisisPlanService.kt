package de.vinz.openfls.domains.documents.service

import de.vinz.openfls.common.audit.AuditActorService
import de.vinz.openfls.domains.clients.service.ClientService
import de.vinz.openfls.domains.documents.dto.CrisisPlanContentDto
import de.vinz.openfls.domains.documents.dto.CrisisPlanDeleteResult
import de.vinz.openfls.domains.documents.dto.CrisisPlanListItemResponse
import de.vinz.openfls.domains.documents.dto.CrisisPlanResponse
import de.vinz.openfls.domains.documents.dto.CrisisPlanReviewResult
import de.vinz.openfls.domains.documents.dto.CrisisPlanUploadResult
import de.vinz.openfls.domains.documents.entity.ClientDocument
import de.vinz.openfls.domains.documents.entity.ClientDocumentAuditAction
import de.vinz.openfls.domains.documents.entity.ClientDocumentAuditLog
import de.vinz.openfls.domains.documents.entity.ClientDocumentType
import de.vinz.openfls.domains.documents.repository.ClientDocumentAuditLogRepository
import de.vinz.openfls.domains.documents.repository.ClientDocumentRepository
import de.vinz.openfls.domains.permissions.service.AccessService
import de.vinz.openfls.logging.StructuredLog
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.security.MessageDigest
import java.time.Clock
import java.time.LocalDate
import java.time.LocalDateTime

/**
 * Anlegen, Ersetzen, Prüfen, Löschen und Lesen des Krisenplans (PDF) einer Klient:in. Es gibt nur den aktuellen Stand;
 * die Änderungen stehen im Audit-Log. Archivierte Klient:innen sind schreibgeschützt.
 */
@Service
class CrisisPlanService(
    private val clientService: ClientService,
    private val documentRepository: ClientDocumentRepository,
    private val contentStore: DocumentContentStore,
    private val auditLogRepository: ClientDocumentAuditLogRepository,
    private val statusService: CrisisPlanStatusService,
    private val accessService: AccessService,
    private val auditActorService: AuditActorService,
    private val clock: Clock
) {

    @Transactional(readOnly = true)
    fun getCrisisPlanByClientId(clientId: Long): CrisisPlanResponse? {
        val client = clientService.getEntityById(clientId) ?: return null
        return statusService.getCrisisPlanByClientId(clientId, client.archived)
    }

    @Transactional(readOnly = true)
    fun getContentByClientId(clientId: Long): CrisisPlanContentDto? {
        val document = documentRepository.findByClientIdAndType(clientId, TYPE) ?: return null
        val content = contentStore.read(document.id) ?: return null
        return CrisisPlanContentDto(document.fileName, content)
    }

    /** Alle nicht archivierten Klient:innen mit Zustand ihres Krisenplans, sortiert nach Name. */
    @Transactional(readOnly = true)
    fun getCrisisPlanList(): List<CrisisPlanListItemResponse> {
        val reviewDays = statusService.getReviewDays()
        val isAdmin = accessService.isAdmin()
        val affiliatedInstitutionIds = if (isAdmin) emptyList() else accessService.getAffiliatedInstitutionIds()
        return documentRepository.findCrisisPlanClientRowDtos(TYPE).map { row ->
            val status = statusService.evaluate(row.issuedOn, row.lastReviewedAt, reviewDays)
            CrisisPlanListItemResponse(
                clientId = row.clientId,
                firstName = row.firstName,
                lastName = row.lastName,
                institutionId = row.institutionId,
                institutionName = row.institutionName,
                status = status.status,
                issuedOn = row.issuedOn,
                lastReviewedAt = row.lastReviewedAt,
                nextReviewDue = status.nextReviewDue,
                daysOverdue = status.daysOverdue,
                canManage = isAdmin || affiliatedInstitutionIds.contains(row.institutionId)
            )
        }
    }

    @Transactional
    fun upload(clientId: Long, fileName: String, content: ByteArray, issuedOn: LocalDate): CrisisPlanUploadResult {
        val client = clientService.getEntityById(clientId) ?: return CrisisPlanUploadResult.ClientNotFound
        if (client.archived) return CrisisPlanUploadResult.ClientArchived
        if (content.isEmpty()) return CrisisPlanUploadResult.EmptyFile
        if (content.size > MAX_SIZE_BYTES) return CrisisPlanUploadResult.TooLarge
        if (!isPdf(content)) return CrisisPlanUploadResult.NotPdf
        // Ein Tag Toleranz: Server- und Nutzerzeitzone können um bis zu einen Kalendertag abweichen.
        if (issuedOn.isAfter(LocalDate.now(clock).plusDays(1))) return CrisisPlanUploadResult.IssuedOnInFuture

        val actor = auditActorService.currentActor()
        val now = LocalDateTime.now(clock)
        val existing = documentRepository.findByClientIdAndType(clientId, TYPE)
        val document = existing ?: ClientDocument(clientId = clientId, type = TYPE)
        document.fileName = sanitizeFileName(fileName)
        document.contentType = PDF_CONTENT_TYPE
        document.sizeBytes = content.size.toLong()
        document.sha256 = sha256(content)
        document.issuedOn = issuedOn
        document.lastReviewedAt = null
        document.lastReviewedBy = null
        document.uploadedAt = now
        document.uploadedBy = actor

        val saved = documentRepository.save(document)
        contentStore.write(saved.id, content)
        writeAudit(saved, if (existing == null) ClientDocumentAuditAction.UPLOADED else ClientDocumentAuditAction.REPLACED, actor, now)
        StructuredLog.audit(
            if (existing == null) "crisis_plan.uploaded" else "crisis_plan.replaced", "success", "client", clientId.toString()
        )
        return CrisisPlanUploadResult.Success(statusService.toResponse(saved, false, statusService.getReviewDays()))
    }

    /** Bestätigt, dass der Krisenplan weiterhin aktuell ist. */
    @Transactional
    fun review(clientId: Long): CrisisPlanReviewResult {
        val client = clientService.getEntityById(clientId) ?: return CrisisPlanReviewResult.NotFound
        if (client.archived) return CrisisPlanReviewResult.ClientArchived
        val document = documentRepository.findByClientIdAndType(clientId, TYPE) ?: return CrisisPlanReviewResult.NotFound

        val actor = auditActorService.currentActor()
        val now = LocalDateTime.now(clock)
        document.lastReviewedAt = now
        document.lastReviewedBy = actor
        val saved = documentRepository.save(document)
        writeAudit(saved, ClientDocumentAuditAction.REVIEWED, actor, now)
        StructuredLog.audit("crisis_plan.reviewed", "success", "client", clientId.toString())
        return CrisisPlanReviewResult.Success(statusService.toResponse(saved, false, statusService.getReviewDays()))
    }

    @Transactional
    fun delete(clientId: Long): CrisisPlanDeleteResult {
        val client = clientService.getEntityById(clientId) ?: return CrisisPlanDeleteResult.NotFound
        if (client.archived) return CrisisPlanDeleteResult.ClientArchived
        val document = documentRepository.findByClientIdAndType(clientId, TYPE) ?: return CrisisPlanDeleteResult.NotFound

        val response = statusService.toResponse(document, false, statusService.getReviewDays())
        remove(document)
        StructuredLog.audit("crisis_plan.deleted", "success", "client", clientId.toString())
        return CrisisPlanDeleteResult.Success(response)
    }

    /** Entfernt alle Dokumente einer Klient:in, die gelöscht wird. */
    @Transactional
    fun deleteAllByClientId(clientId: Long) {
        documentRepository.findAllByClientId(clientId).forEach { remove(it) }
    }

    private fun remove(document: ClientDocument) {
        contentStore.delete(document.id)
        documentRepository.delete(document)
        writeAudit(document, ClientDocumentAuditAction.DELETED, auditActorService.currentActor(), LocalDateTime.now(clock))
    }

    private fun writeAudit(document: ClientDocument, action: ClientDocumentAuditAction, actor: String, at: LocalDateTime) {
        auditLogRepository.save(
            ClientDocumentAuditLog(
                clientId = document.clientId,
                type = document.type,
                action = action,
                changedAt = at,
                actor = actor,
                issuedOn = document.issuedOn,
                fileName = document.fileName,
                sizeBytes = document.sizeBytes
            )
        )
    }

    private fun isPdf(content: ByteArray): Boolean =
        content.size >= PDF_MAGIC.size && PDF_MAGIC.indices.all { content[it] == PDF_MAGIC[it] }

    private fun sanitizeFileName(fileName: String): String {
        val name = fileName.substringAfterLast('/').substringAfterLast('\\')
            .filter { !it.isISOControl() }
            .trim()
            .take(MAX_FILE_NAME_LENGTH)
        return name.ifBlank { DEFAULT_FILE_NAME }
    }

    private fun sha256(content: ByteArray): String =
        MessageDigest.getInstance("SHA-256").digest(content).joinToString("") { "%02x".format(it) }

    companion object {
        const val MAX_SIZE_BYTES = 10 * 1024 * 1024
        private const val PDF_CONTENT_TYPE = "application/pdf"
        private const val DEFAULT_FILE_NAME = "krisenplan.pdf"
        private const val MAX_FILE_NAME_LENGTH = 255
        private val TYPE = ClientDocumentType.CRISIS_PLAN
        private val PDF_MAGIC = "%PDF-".toByteArray(Charsets.US_ASCII)
    }
}
