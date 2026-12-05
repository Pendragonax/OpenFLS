package de.vinz.openfls.domains.assistancePlans.dto

/** Die vier Ansichten der Leistungen eines Hilfeplans (Monatsauswertung). */
enum class AssistancePlanServiceViewType(val fileName: String) {
    /** Pro Tag: Kategorien-Kürzel, Minuten, Mitarbeiter-Kürzel (alle Leistungen). */
    TOTAL("gesamt"),

    /** Wie [TOTAL], nur Leistungen von Fachkräften. */
    PROFESSIONAL("fachkraefte"),

    /** Wie [TOTAL], nur Leistungen von Mitarbeitenden, die für den Kostenträger keine Fachkraft sind. */
    NON_PROFESSIONAL("keine_fachkraefte"),

    /** Pro Leistung: Datum und Uhrzeit, Stunden, Kategorien, Inhalt, Mitarbeiter. */
    DETAILED("detail")
}
