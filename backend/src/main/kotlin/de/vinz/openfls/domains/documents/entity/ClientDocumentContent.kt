package de.vinz.openfls.domains.documents.entity

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.Id
import jakarta.persistence.Lob
import jakarta.persistence.Table

@Entity
@Table(name = "client_document_content")
class ClientDocumentContent(
    @Id
    @Column(name = "document_id")
    var documentId: Long = 0,

    @Lob
    @Column(nullable = false)
    var content: ByteArray = ByteArray(0)
)
