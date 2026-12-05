package de.vinz.openfls.domains.assistancePlans.service

import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanServiceViewType
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.YearMonth
import java.time.format.DateTimeFormatter

/** Eine Leistung des Hilfeplans in der Form, die die Ansichten brauchen. */
data class ServiceViewEntry(
    val start: LocalDateTime,
    val end: LocalDateTime,
    val title: String,
    val content: String,
    val minutes: Int,
    val employeeId: Long,
    val categories: List<ServiceViewCategory>
)

data class ServiceViewCategory(val title: String, val shortcut: String)

/** Name eines Mitarbeitenden; fehlt er, bleibt der Name leer. */
data class ServiceViewEmployee(val id: Long, val firstName: String, val lastName: String)

/** Mitarbeitende, die für einen Kostenträger bis [end] (null = unbegrenzt) keine Fachkraft sind. */
data class ServiceViewUnprofessional(val employeeId: Long, val sponsorId: Long, val end: LocalDate?)

/**
 * Berechnet die Zeilen der vier Monatsansichten der Leistungen eines Hilfeplans. Die Regeln entsprechen der bisherigen
 * Berechnung im Angular-Frontend (`assistance-plan-evaluation`), damit Anzeige und Export das gleiche Ergebnis liefern.
 */
object AssistancePlanServiceViewCalculator {

    private val dateFormat = DateTimeFormatter.ofPattern("dd.MM.yyyy")
    private val timeFormat = DateTimeFormatter.ofPattern("HH:mm:ss")

    fun calculate(
        type: AssistancePlanServiceViewType,
        month: YearMonth,
        sponsorId: Long,
        services: List<ServiceViewEntry>,
        employees: List<ServiceViewEmployee>,
        unprofessionals: List<ServiceViewUnprofessional>
    ): List<List<String>> {
        val names = employees.associateBy { it.id }
        return when (type) {
            AssistancePlanServiceViewType.TOTAL ->
                dayTable(services, month, names)

            AssistancePlanServiceViewType.PROFESSIONAL ->
                dayTable(services.filter { isProfessional(it, sponsorId, unprofessionals) }, month, names)

            AssistancePlanServiceViewType.NON_PROFESSIONAL ->
                dayTable(services.filter { !isProfessional(it, sponsorId, unprofessionals) }, month, names)

            AssistancePlanServiceViewType.DETAILED -> detailedTable(services, month, names)
        }
    }

    private fun dayTable(
        services: List<ServiceViewEntry>,
        month: YearMonth,
        names: Map<Long, ServiceViewEmployee>
    ): List<List<String>> {
        val categories = Array(month.lengthOfMonth()) { "" }
        val minutes = IntArray(month.lengthOfMonth())
        val initials = Array(month.lengthOfMonth()) { "" }

        services.filter { inMonth(it, month) }.forEach { service ->
            val index = service.start.dayOfMonth - 1
            service.categories.sortedBy { it.shortcut }.forEach { categories[index] = concatIfNotExists(categories[index], it.shortcut) }
            minutes[index] += service.minutes
            initials[index] = concatIfNotExists(initials[index], initialsOf(fullName(names[service.employeeId]), 2))
        }

        return categories.indices.map { listOf((it + 1).toString(), categories[it], minutes[it].toString(), initials[it]) }
    }

    private fun detailedTable(
        services: List<ServiceViewEntry>,
        month: YearMonth,
        names: Map<Long, ServiceViewEmployee>
    ): List<List<String>> =
        services.filter { inMonth(it, month) }.sortedBy { it.start }.map { service ->
            var categories = ""
            service.categories.sortedBy { it.title }.forEach { categories = concatIfNotExists(categories, it.title) }
            val employee = names[service.employeeId]
            listOf(
                service.start.format(dateFormat) + "\n" + service.start.toLocalTime().format(timeFormat) + " - " + service.end.toLocalTime().format(timeFormat),
                jsNumber(roundTo2Digits(service.minutes / 60.0)),
                categories,
                (if (service.title.isNotEmpty()) service.title + "\n\n" else "") + service.content,
                "${employee?.firstName.orEmpty()} ${employee?.lastName.orEmpty()}"
            )
            }

    private fun inMonth(service: ServiceViewEntry, month: YearMonth) = YearMonth.from(service.start) == month

    /** Fachkraft = es gibt keinen für den Kostenträger geltenden Eintrag, der zum Beginn der Leistung noch gilt. */
    private fun isProfessional(service: ServiceViewEntry, sponsorId: Long, unprofessionals: List<ServiceViewUnprofessional>): Boolean =
        unprofessionals.none {
            it.employeeId == service.employeeId && it.sponsorId == sponsorId &&
                (it.end == null || it.end.atTime(LocalTime.of(23, 59, 59)).isAfter(service.start))
        }

    private fun fullName(employee: ServiceViewEmployee?) = "${employee?.firstName.orEmpty()} ${employee?.lastName.orEmpty()}"

    /** Wie `Converter.getInitials`: je Wort die ersten [amount] Zeichen. */
    private fun initialsOf(text: String, amount: Int): String =
        text.split(" ").joinToString("") { if (it.length > amount - 1) it.take(amount) else it }

    /** Wie `Converter.concatStringIfNotExists` mit Komma (die Enthalten-Prüfung gilt für Teiltexte). */
    private fun concatIfNotExists(target: String, value: String): String = when {
        target.isEmpty() -> value
        !target.contains(value) -> "$target,$value"
        else -> target
    }

    /** Wie `Converter.roundTo2Digits` (`Math.round(x * 100) / 100`). */
    private fun roundTo2Digits(value: Double): Double = Math.round(value * 100) / 100.0

    /** Zahl als Text wie in JavaScript: ganze Zahlen ohne Nachkommastelle. */
    private fun jsNumber(value: Double): String =
        if (value == Math.floor(value)) value.toLong().toString() else value.toString()
}
