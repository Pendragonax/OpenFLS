package de.vinz.openfls.domains.documents.entity

import jakarta.persistence.*
import java.time.LocalDate
import java.time.LocalDateTime

@Entity
@Table(name = "client_document_audit_logs")
class ClientDocumentAuditLog(
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    var id: Long = 0,

    @Column(name = "client_id", nullable = false)
    var clientId: Long = 0,

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    var type: ClientDocumentType = ClientDocumentType.CRISIS_PLAN,

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    var action: ClientDocumentAuditAction = ClientDocumentAuditAction.UPLOADED,

    @Column(name = "changed_at", nullable = false)
    var changedAt: LocalDateTime = LocalDateTime.MIN,

    @Column(nullable = false, length = 128)
    var actor: String = "system",

    @Column(name = "issued_on")
    var issuedOn: LocalDate? = null,

    @Column(name = "file_name", length = 255)
    var fileName: String? = null,

    @Column(name = "size_bytes")
    var sizeBytes: Long? = null
)
