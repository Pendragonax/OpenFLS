package de.vinz.openfls.domains.documents.entity

import jakarta.persistence.*
import java.time.LocalDate
import java.time.LocalDateTime

/** Metadaten eines Dokuments; der Inhalt liegt getrennt im [DocumentContentStore][de.vinz.openfls.domains.documents.service.DocumentContentStore]. */
@Entity
@Table(name = "client_document")
class ClientDocument(
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    var id: Long = 0,

    @Column(name = "client_id", nullable = false)
    var clientId: Long = 0,

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    var type: ClientDocumentType = ClientDocumentType.CRISIS_PLAN,

    @Column(name = "file_name", nullable = false, length = 255)
    var fileName: String = "",

    @Column(name = "content_type", nullable = false, length = 100)
    var contentType: String = "",

    @Column(name = "size_bytes", nullable = false)
    var sizeBytes: Long = 0,

    @Column(nullable = false, length = 64)
    var sha256: String = "",

    @Column(name = "issued_on", nullable = false)
    var issuedOn: LocalDate = LocalDate.MIN,

    @Column(name = "last_reviewed_at")
    var lastReviewedAt: LocalDateTime? = null,

    @Column(name = "last_reviewed_by", length = 128)
    var lastReviewedBy: String? = null,

    @Column(name = "uploaded_at", nullable = false)
    var uploadedAt: LocalDateTime = LocalDateTime.MIN,

    @Column(name = "uploaded_by", nullable = false, length = 128)
    var uploadedBy: String = "system"
)
