package de.vinz.openfls.domains.institutions.dto

/** Ein laufender Hilfeplan mit Handlungsbedarf; nur Name, Plan und Anlässe, keine Inhalte. */
data class InstitutionAttentionItemResponse(
    val clientId: Long,
    val clientFirstName: String,
    val clientLastName: String,
    val assistancePlanId: Long,
    val reasons: List<InstitutionAttentionReason>,
    /** `true`, wenn mindestens ein Anlass die kritische Schwelle erreicht. */
    val critical: Boolean,
    /** Tage bis zum letzten Tag des Plans (0 = endet heute). */
    val daysUntilEnd: Long?,
    /** Tage seit der letzten Leistung, `null` ohne Leistung. */
    val daysSinceLastService: Long?
)
