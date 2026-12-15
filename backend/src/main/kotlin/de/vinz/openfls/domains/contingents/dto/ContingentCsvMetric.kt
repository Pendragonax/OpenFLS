package de.vinz.openfls.domains.contingents.dto

/** Kennzahl der Kontingent-Auswertung für den CSV-Export (eine Kennzahl je Datei). */
enum class ContingentCsvMetric(val fileName: String) {
    CONTINGENT("kontingent"),
    EXECUTED("geleistet"),
    PERCENT("prozent"),
    SUMMED_PERCENT("summiert"),
    MISSING("nicht_geleistet"),
    ABSENCE_DAYS("abwesenheitstage")
}
