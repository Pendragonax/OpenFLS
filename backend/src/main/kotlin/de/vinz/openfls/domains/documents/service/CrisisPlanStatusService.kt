package de.vinz.openfls.domains.documents.service

import de.vinz.openfls.architecture.InternalEntityApi
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanSettingsService
import de.vinz.openfls.domains.documents.dto.CrisisPlanResponse
import de.vinz.openfls.domains.documents.dto.CrisisPlanStatus
import de.vinz.openfls.domains.documents.dto.CrisisPlanStatusDto
import de.vinz.openfls.domains.documents.entity.ClientDocument
import de.vinz.openfls.domains.documents.entity.ClientDocumentType
import de.vinz.openfls.domains.documents.repository.ClientDocumentRepository
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.temporal.ChronoUnit

/**
 * Berechnet, ob der Krisenplan einer Klient:in aktuell ist. Maßgeblich ist das jüngere von „gültig/eingestellt am“ und
 * „zuletzt geprüft am“; ab dann gilt der Plan so viele Tage, wie die Hilfeplan-Einstellungen vorgeben.
 */
@Service
class CrisisPlanStatusService(
    private val documentRepository: ClientDocumentRepository,
    private val settingsService: AssistancePlanSettingsService,
    private val clock: Clock
) {

    @Transactional(readOnly = true)
    fun getReviewDays(): Int = settingsService.get().crisisPlanReviewDays

    fun evaluate(issuedOn: LocalDate?, lastReviewedAt: LocalDateTime?, reviewDays: Int): CrisisPlanStatusDto {
        if (issuedOn == null) {
            return CrisisPlanStatusDto(CrisisPlanStatus.MISSING, null, 0)
        }
        val reference = maxOf(issuedOn, lastReviewedAt?.toLocalDate() ?: issuedOn)
        val nextReviewDue = reference.plusDays(reviewDays.toLong())
        val today = LocalDate.now(clock)
        return if (today.isAfter(nextReviewDue)) {
            CrisisPlanStatusDto(CrisisPlanStatus.REVIEW_DUE, nextReviewDue, ChronoUnit.DAYS.between(nextReviewDue, today))
        } else {
            CrisisPlanStatusDto(CrisisPlanStatus.CURRENT, nextReviewDue, 0)
        }
    }

    /** Zustand des Krisenplans je Klient:in-Id (auch ohne Plan, dann [CrisisPlanStatus.MISSING]). */
    @Transactional(readOnly = true)
    fun getStatusesByClientIds(clientIds: Collection<Long>): Map<Long, CrisisPlanStatusDto> {
        val reviewDays = getReviewDays()
        val documents = documentRepository.findAllByClientIdInAndType(clientIds, ClientDocumentType.CRISIS_PLAN)
            .associateBy { it.clientId }
        return clientIds.associateWith { evaluate(documents[it]?.issuedOn, documents[it]?.lastReviewedAt, reviewDays) }
    }

    /** Krisenplan-Zustand einer Klient:in; archivierte Klient:innen haben den Zustand [CrisisPlanStatus.NONE]. */
    @Transactional(readOnly = true)
    fun getCrisisPlanByClientId(clientId: Long, archived: Boolean): CrisisPlanResponse {
        val document = documentRepository.findByClientIdAndType(clientId, ClientDocumentType.CRISIS_PLAN)
        return toResponse(document, archived, getReviewDays())
    }

    @InternalEntityApi
    fun toResponse(document: ClientDocument?, archived: Boolean, reviewDays: Int): CrisisPlanResponse {
        val status = evaluate(document?.issuedOn, document?.lastReviewedAt, reviewDays)
        return CrisisPlanResponse(
            status = if (archived) CrisisPlanStatus.NONE else status.status,
            fileName = document?.fileName,
            sizeBytes = document?.sizeBytes,
            issuedOn = document?.issuedOn,
            lastReviewedAt = document?.lastReviewedAt,
            lastReviewedBy = document?.lastReviewedBy,
            uploadedAt = document?.uploadedAt,
            uploadedBy = document?.uploadedBy,
            nextReviewDue = status.nextReviewDue,
            daysOverdue = if (archived) 0 else status.daysOverdue
        )
    }
}
