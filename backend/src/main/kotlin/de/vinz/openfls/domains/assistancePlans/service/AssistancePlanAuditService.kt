package de.vinz.openfls.domains.assistancePlans.service

import de.vinz.openfls.common.audit.AuditActorService
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanAuditLogResponse
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanAuditLog
import de.vinz.openfls.domains.assistancePlans.repository.AssistancePlanAuditLogRepository
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.time.LocalDateTime

/** Schreibt und liest die Änderungshistorie von Hilfeplänen und Zielen; die Person steht mit Vor- und Nachnamen im Eintrag. */
@Service
class AssistancePlanAuditService(
    private val auditLogRepository: AssistancePlanAuditLogRepository,
    private val auditActorService: AuditActorService,
    private val clock: Clock
) {

    @Transactional
    fun record(assistancePlanId: Long, entries: List<AuditEntry>) {
        if (entries.isEmpty()) return
        val actor = auditActorService.currentActor()
        val now = LocalDateTime.now(clock)
        auditLogRepository.saveAll(entries.map {
            AssistancePlanAuditLog(
                assistancePlanId = assistancePlanId,
                action = it.action,
                subject = it.subject,
                subjectLabel = it.subjectLabel?.take(255),
                field = it.field,
                beforeValue = it.before?.take(1024),
                afterValue = it.after?.take(1024),
                changedAt = now,
                actor = actor
            )
        })
    }

    @Transactional(readOnly = true)
    fun getAuditHistoryByAssistancePlanId(assistancePlanId: Long): List<AssistancePlanAuditLogResponse> =
        auditLogRepository.findAllByAssistancePlanIdOrderByChangedAtDescIdDesc(assistancePlanId).map(AssistancePlanAuditLogResponse::from)
}
