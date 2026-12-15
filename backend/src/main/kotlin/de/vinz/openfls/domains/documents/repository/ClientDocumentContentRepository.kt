package de.vinz.openfls.domains.documents.repository

import de.vinz.openfls.domains.documents.entity.ClientDocumentContent
import org.springframework.data.jpa.repository.JpaRepository

interface ClientDocumentContentRepository : JpaRepository<ClientDocumentContent, Long>
