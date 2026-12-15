package de.vinz.openfls.domains.documents.repository

import de.vinz.openfls.domains.documents.dto.CrisisPlanClientRowDto
import de.vinz.openfls.domains.documents.entity.ClientDocument
import de.vinz.openfls.domains.documents.entity.ClientDocumentType
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.query.Param

interface ClientDocumentRepository : JpaRepository<ClientDocument, Long> {

    fun findByClientIdAndType(clientId: Long, type: ClientDocumentType): ClientDocument?

    fun findAllByClientIdInAndType(clientIds: Collection<Long>, type: ClientDocumentType): List<ClientDocument>

    fun findAllByClientId(clientId: Long): List<ClientDocument>

    /** Alle nicht archivierten Klient:innen mit den Metadaten ihres Dokuments (`null` ohne Dokument), ohne den Inhalt zu laden. */
    @Query(
        """
        SELECT new de.vinz.openfls.domains.documents.dto.CrisisPlanClientRowDto(
            c.id, c.firstName, c.lastName, i.id, i.name, d.issuedOn, d.lastReviewedAt)
        FROM Client c
        JOIN c.institution i
        LEFT JOIN ClientDocument d ON d.clientId = c.id AND d.type = :type
        WHERE c.archived = false
        ORDER BY c.lastName ASC, c.firstName ASC
        """
    )
    fun findCrisisPlanClientRowDtos(@Param("type") type: ClientDocumentType): List<CrisisPlanClientRowDto>
}
