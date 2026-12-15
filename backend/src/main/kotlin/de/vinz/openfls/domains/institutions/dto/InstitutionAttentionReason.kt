package de.vinz.openfls.domains.institutions.dto

/** Anlass, warum ein laufender Hilfeplan im Bereichs-Hub unter „Handlungsbedarf“ steht. */
enum class InstitutionAttentionReason {
    /** Das Ende des Plans liegt innerhalb der Warnschwelle der Hilfeplan-Einstellungen. */
    PLAN_ENDING,
    /** Die letzte Leistung der Klient:in liegt länger zurück als die Warnschwelle. */
    SERVICE_STALE,
    /** Die geleisteten Stunden weichen von den bewilligten ab (Jahr oder Plan). */
    HOURS_OFF,
    /** Die Stundenangaben des Plans sind widersprüchlich. */
    ILLEGAL_HOURS,
    /** Die Klient:in hat noch keinen Krisenplan. */
    CRISIS_PLAN_MISSING,
    /** Der Krisenplan ist länger nicht geprüft worden, als die Einstellungen erlauben. */
    CRISIS_PLAN_REVIEW_DUE
}
