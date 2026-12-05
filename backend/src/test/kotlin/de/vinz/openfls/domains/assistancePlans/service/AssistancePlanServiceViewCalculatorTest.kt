package de.vinz.openfls.domains.assistancePlans.service

import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanServiceViewType
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.YearMonth

/** Erwartete Werte folgen der bisherigen Berechnung im Angular-Frontend (assistance-plan-evaluation). */
class AssistancePlanServiceViewCalculatorTest {

    private val month = YearMonth.of(2026, 2)
    private val categoryA = ServiceViewCategory("Alltag", "AL")
    private val categoryB = ServiceViewCategory("Beratung", "BE")
    private val employees = listOf(ServiceViewEmployee(1, "Erika", "Muster"), ServiceViewEmployee(2, "Paul", "Alt"))

    private fun entry(day: Int, hour: Int, minutes: Int, employeeId: Long = 1, vararg categories: ServiceViewCategory, title: String = "", content: String = "") =
        ServiceViewEntry(
            start = LocalDateTime.of(2026, 2, day, hour, 0),
            end = LocalDateTime.of(2026, 2, day, hour, 0).plusMinutes(minutes.toLong()),
            title = title, content = content, minutes = minutes, employeeId = employeeId, categories = categories.toList()
        )

    private fun calc(type: AssistancePlanServiceViewType, services: List<ServiceViewEntry>, unprofessionals: List<ServiceViewUnprofessional> = emptyList()) =
        AssistancePlanServiceViewCalculator.calculate(type, month, 7, services, employees, unprofessionals)

    @Test
    fun total_hasOneRowPerDayOfMonthAndSumsMinutes() {
        val table = calc(
            AssistancePlanServiceViewType.TOTAL,
            listOf(entry(3, 9, 90, 1, categoryA), entry(3, 14, 30, 2, categoryA, categoryB), entry(4, 9, 60, 1))
        )
        assertThat(table).hasSize(28)
        assertThat(table[0]).containsExactly("1", "", "0", "")
        assertThat(table[2]).containsExactly("3", "AL,BE", "120", "ErMu,PaAl")
        assertThat(table[3]).containsExactly("4", "", "60", "ErMu")
    }

    @Test
    fun total_ignoresServicesOfOtherMonths() {
        val other = ServiceViewEntry(LocalDateTime.of(2026, 3, 1, 9, 0), LocalDateTime.of(2026, 3, 1, 10, 0), "", "", 60, 1, emptyList())

        assertThat(calc(AssistancePlanServiceViewType.TOTAL, listOf(other)).sumOf { it[2].toInt() }).isZero()
    }

    @Test
    fun total_unknownEmployeeGivesEmptyInitials() {
        val table = calc(AssistancePlanServiceViewType.TOTAL, listOf(entry(2, 9, 60, employeeId = 99)))

        assertThat(table[1]).containsExactly("2", "", "60", "")
    }

    @Test
    fun professional_splitsByUnprofessionalEntryOfTheSponsor() {
        val services = listOf(entry(3, 9, 60, 1), entry(3, 10, 30, 2))
        val states = listOf(ServiceViewUnprofessional(employeeId = 2, sponsorId = 7, end = null))

        val professional = calc(AssistancePlanServiceViewType.PROFESSIONAL, services, states)
        val nonProfessional = calc(AssistancePlanServiceViewType.NON_PROFESSIONAL, services, states)
        assertThat(professional[2]).containsExactly("3", "", "60", "ErMu")
        assertThat(nonProfessional[2]).containsExactly("3", "", "30", "PaAl")
    }

    @Test
    fun professional_entryOfAnotherSponsorOrEndedEntryDoesNotCount() {
        val services = listOf(entry(3, 9, 60, 2), entry(20, 9, 45, 2))
        val states = listOf(
            ServiceViewUnprofessional(2, sponsorId = 8, end = null),
            ServiceViewUnprofessional(2, sponsorId = 7, end = LocalDate.of(2026, 2, 3))
        )

        val nonProfessional = calc(AssistancePlanServiceViewType.NON_PROFESSIONAL, services, states)

        // Der Eintrag gilt bis 03.02. 23:59:59: die Leistung am 3. um 9 Uhr zählt noch, die am 20. nicht mehr.
        assertThat(nonProfessional[2][2]).isEqualTo("60")
        assertThat(nonProfessional[19][2]).isEqualTo("0")
    }

    @Test
    fun detailed_listsServicesSortedByStartWithFormattedValues() {
        val table = calc(
            AssistancePlanServiceViewType.DETAILED,
            listOf(
                entry(5, 14, 45, 2, categoryB, title = "", content = "Spaziergang"),
                entry(3, 9, 90, 1, categoryA, categoryB, title = "Kochen", content = "Nudeln")
            )
        )
        assertThat(table[0]).containsExactly("03.02.2026\n09:00:00 - 10:30:00", "1.5", "Alltag,Beratung", "Kochen\n\nNudeln", "Erika Muster")
        assertThat(table[1]).containsExactly("05.02.2026\n14:00:00 - 14:45:00", "0.75", "Beratung", "Spaziergang", "Paul Alt")
    }

    @Test
    fun detailed_wholeHoursHaveNoDecimalsAndUnknownEmployeeKeepsASpace() {
        val table = calc(AssistancePlanServiceViewType.DETAILED, listOf(entry(2, 9, 120, employeeId = 99)))

        assertThat(table.single()[1]).isEqualTo("2")
        assertThat(table.single()[4]).isEqualTo(" ")
    }

    @Test
    fun detailed_roundsHoursToTwoDigits() {
        val table = calc(AssistancePlanServiceViewType.DETAILED, listOf(entry(2, 9, 20)))

        assertThat(table.single()[1]).isEqualTo("0.33")
    }
}
