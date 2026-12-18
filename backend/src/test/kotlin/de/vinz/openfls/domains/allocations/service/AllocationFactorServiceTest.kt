package de.vinz.openfls.domains.allocations.service

import de.vinz.openfls.domains.institutions.dto.InstitutionAllocationSettingsResponse
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class AllocationFactorServiceTest {

    private val service = AllocationFactorService()

    private fun settings(factorEnabled: Boolean = true, vacation: Int = 30, sick: Int = 15) =
        InstitutionAllocationSettingsResponse(true, factorEnabled, vacation, sick, 30, 30)

    @Test
    fun getFactorByYear_isWorkdaysDividedByWorkdaysMinusPlannedAbsence() {
        val factor = service.getFactorByYear(2026, settings())

        // Die Zahl der Arbeitstage kommt aus DateService (hessische Feiertage); hier nur die Formel.
        assertThat(factor.workdays).isBetween(250, 256)
        assertThat(factor.plannedAbsenceDays).isEqualTo(45)
        assertThat(factor.applied).isTrue()
        assertThat(factor.factor).isEqualTo(factor.workdays.toDouble() / (factor.workdays - 45))
    }

    @Test
    fun getFactorByYear_twoHoursApproved_planAboutTwoHoursTwentyFiveToTwentySixMinutes() {
        val factor = service.getFactorByYear(2026, settings())

        assertThat(Math.round(120 * factor.factor)).isBetween(145L, 146L)
    }

    @Test
    fun getFactorByYear_factorDisabled_isOneAndNotApplied() {
        val factor = service.getFactorByYear(2026, settings(factorEnabled = false))

        assertThat(factor.applied).isFalse()
        assertThat(factor.factor).isEqualTo(1.0)
        assertThat(factor.workdays).isBetween(250, 256)
    }

    @Test
    fun getFactorByYear_noPlannedAbsence_isOne() {
        val factor = service.getFactorByYear(2026, settings(vacation = 0, sick = 0))

        assertThat(factor.factor).isEqualTo(1.0)
        assertThat(factor.applied).isTrue()
    }

    @Test
    fun getFactorByYear_absenceNotBelowWorkdays_isNotApplied() {
        val factor = service.getFactorByYear(2026, settings(vacation = 200, sick = 100))

        assertThat(factor.applied).isFalse()
        assertThat(factor.factor).isEqualTo(1.0)
    }
}
