package de.vinz.openfls.domains.documents.service

import de.vinz.openfls.domains.documents.entity.ClientDocumentContent
import de.vinz.openfls.domains.documents.repository.ClientDocumentContentRepository
import org.springframework.data.repository.findByIdOrNull
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional

@Component
class DatabaseDocumentContentStore(
    private val contentRepository: ClientDocumentContentRepository
) : DocumentContentStore {

    @Transactional
    override fun write(documentId: Long, content: ByteArray) {
        contentRepository.save(ClientDocumentContent(documentId = documentId, content = content))
    }

    @Transactional(readOnly = true)
    override fun read(documentId: Long): ByteArray? = contentRepository.findByIdOrNull(documentId)?.content

    @Transactional
    override fun delete(documentId: Long) {
        contentRepository.deleteById(documentId)
    }
}
