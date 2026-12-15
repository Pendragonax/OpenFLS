package de.vinz.openfls.domains.institutions.dto

/** Kennzahlen der laufenden Hilfepläne nicht archivierter Klient:innen eines Bereichs. */
data class InstitutionPlanSummaryResponse(
    val activeCount: Int,
    val endingCount: Int,
    val hoursOffCount: Int,
    /** Laufende Pläne ohne jeden Anlass. */
    val inOrderCount: Int
)
