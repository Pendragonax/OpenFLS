package de.vinz.openfls.domains.documents.dto

import java.time.LocalDate

data class CrisisPlanStatusDto(
    val status: CrisisPlanStatus,
    /** Letzter Tag, an dem der Plan noch als aktuell gilt; `null` ohne Plan. */
    val nextReviewDue: LocalDate?,
    /** Tage seit Ablauf der Prüffrist, 0 solange der Plan aktuell ist. */
    val daysOverdue: Long
)
