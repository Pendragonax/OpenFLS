package de.vinz.openfls.domains.assistancePlans.dto

/**
 * Admin-Einstellungen für Hilfeplan- und Klient:innen-Übersicht:
 * Ab so vielen Tagen vor Ende gilt ein Hilfeplan als „läuft bald aus“ (Warnung) bzw. „kritisch“,
 * ab so vielen Tagen ohne Leistung gilt die Dokumentation als „lange keine Leistung“ (Warnung/kritisch),
 * und der Wochenverlauf zeigt so viele abgeschlossene Wochen.
 */
data class AssistancePlanSettingsResponse(
    val endWarningDays: Int,
    val endCriticalDays: Int,
    val serviceStaleWarningDays: Int,
    val serviceStaleCriticalDays: Int,
    val weeklyOverviewWeeks: Int,
    /** Nach so vielen Tagen ab dem Gültigkeits- bzw. letzten Prüfdatum gilt ein Krisenplan als „Prüfung fällig“. */
    val crisisPlanReviewDays: Int
)
