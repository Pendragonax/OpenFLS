package de.vinz.openfls.domains.contingents.service

import de.vinz.openfls.domains.absence.service.AbsenceService
import de.vinz.openfls.domains.absence.entity.Absence
import de.vinz.openfls.domains.contingents.entity.Contingent
import de.vinz.openfls.domains.services.service.ServiceService
import de.vinz.openfls.domains.services.dto.ServiceCalendarDto
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.eq
import org.mockito.kotlin.mock
import org.mockito.kotlin.whenever
import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

class ContingentCalendarServiceTest {
    private val today: LocalDate = LocalDate.of(2026, 3, 11)
    private val clock: Clock = Clock.fixed(Instant.parse("2026-03-11T09:00:00Z"), ZoneId.of("UTC"))
    private val serviceService: ServiceService = mock()
    private val contingentService: ContingentService = mock()
    private val contingentCalculationService: ContingentCalculationService = mock()
    private val absenceService: AbsenceService = mock()
    private val contingentCalendarService = ContingentCalendarService(serviceService, contingentService, contingentCalculationService, absenceService, clock)

    @Test
    fun generateContingentCalendarFor_multipleServicesSameDay_aggregatesMinutesAndContingent() {
        // Given
        val employeeId = 7L
        val now = today
        val start = now.minusYears(1)
        val serviceDate = now.minusDays(2)
        val otherDate = now.minusDays(1)
        val contingent = Contingent().apply {
            this.start = now.minusMonths(1)
            this.end = null
            this.weeklyMinutes = 600
        }
        val projections = listOf(
            ServiceCalendarDto(
                id = 1,
                start = serviceDate.atTime(9, 0),
                minutes = 60
            ),
            ServiceCalendarDto(
                id = 2,
                start = serviceDate.atTime(13, 0),
                minutes = 30
            ),
            ServiceCalendarDto(
                id = 3,
                start = otherDate.atTime(10, 0),
                minutes = 240
            )
        )

        whenever(contingentService.getAllEntitiesByEmployeeId(employeeId)).thenReturn(listOf(contingent))
        whenever(serviceService.getCalendarServicesByEmployeeIdAndStartAndEnd(employeeId, start, now)).thenReturn(projections)
        whenever(absenceService.getAllEntitiesByEmployeeId(employeeId)).thenReturn(emptyList())
        whenever(contingentCalculationService.calculateContingentMinutesForWorkdayBy(serviceDate, listOf(contingent)))
            .thenReturn(120.0)
        whenever(contingentCalculationService.calculateContingentMinutesForWorkdayBy(otherDate, listOf(contingent)))
            .thenReturn(120.0)
        whenever(contingentCalculationService.calculateContingentMinutesForWorkdayBy(now, listOf(contingent)))
            .thenReturn(60.0)
        whenever(contingentCalculationService.calculateContingentMinutesFor(any(), any(), eq(listOf(contingent))))
            .thenReturn(300)

        // When
        val result = contingentCalendarService.generateContingentCalendarFor(employeeId, now)

        // Then
        assertThat(result.employeeId).isEqualTo(employeeId)
        assertThat(result.days).hasSize(2)

        val aggregatedDay = result.days.first { it.date == serviceDate }
        assertThat(aggregatedDay.executedHours).isEqualTo(1)
        assertThat(aggregatedDay.executedMinutes).isEqualTo(30)
        assertThat(aggregatedDay.contingentHours).isEqualTo(2)
        assertThat(aggregatedDay.contingentMinutes).isEqualTo(0)
        assertThat(aggregatedDay.differenceHours).isEqualTo(0)
        assertThat(aggregatedDay.differenceMinutes).isEqualTo(-30)
        assertThat(aggregatedDay.absence).isFalse()

        val otherDay = result.days.first { it.date == otherDate }
        assertThat(otherDay.executedHours).isEqualTo(4)
        assertThat(otherDay.executedMinutes).isEqualTo(0)
        assertThat(otherDay.contingentHours).isEqualTo(2)
        assertThat(otherDay.contingentMinutes).isEqualTo(0)
        assertThat(otherDay.differenceHours).isEqualTo(2)
        assertThat(otherDay.differenceMinutes).isEqualTo(0)
        assertThat(otherDay.absence).isFalse()

        assertThat(result.today.executedHours).isEqualTo(0)
        assertThat(result.today.executedMinutes).isEqualTo(0)
        assertThat(result.today.contingentHours).isEqualTo(1)
        assertThat(result.today.contingentMinutes).isEqualTo(0)
        assertThat(result.today.differenceHours).isEqualTo(-1)
        assertThat(result.today.differenceMinutes).isEqualTo(0)
    }

    @Test
    fun generateContingentCalendarFor_absenceToday_createsAbsentDayAndZeroTodayTotals() {
        // Given
        val employeeId = 11L
        val now = today
        val start = now.minusYears(1)
        val contingent = Contingent().apply {
            this.start = now.minusMonths(2)
            this.end = null
            this.weeklyMinutes = 1200
        }
        val absences = listOf(now)

        whenever(contingentService.getAllEntitiesByEmployeeId(employeeId)).thenReturn(listOf(contingent))
        whenever(serviceService.getCalendarServicesByEmployeeIdAndStartAndEnd(employeeId, start, now)).thenReturn(emptyList())
        whenever(absenceService.getAllEntitiesByEmployeeId(employeeId)).thenReturn(
            absences.map { Absence(absenceDate = it, employeeId = employeeId) }
        )
        whenever(contingentCalculationService.calculateContingentMinutesForWorkdayBy(now, listOf(contingent)))
            .thenReturn(120.0)
        whenever(contingentCalculationService.calculateContingentMinutesFor(any(), any(), eq(listOf(contingent))))
            .thenReturn(300)

        // When
        val result = contingentCalendarService.generateContingentCalendarFor(employeeId, now)

        // Then
        assertThat(result.days).hasSize(1)
        val absentDay = result.days.first()
        assertThat(absentDay.date).isEqualTo(now)
        assertThat(absentDay.absence).isTrue()
        assertThat(absentDay.executedHours).isEqualTo(0)
        assertThat(absentDay.executedMinutes).isEqualTo(0)
        assertThat(absentDay.contingentHours).isEqualTo(0)
        assertThat(absentDay.contingentMinutes).isEqualTo(0)

        assertThat(result.today.executedHours).isEqualTo(0)
        assertThat(result.today.executedMinutes).isEqualTo(0)
        assertThat(result.today.contingentHours).isEqualTo(0)
        assertThat(result.today.contingentMinutes).isEqualTo(0)
        assertThat(result.today.differenceHours).isEqualTo(0)
        assertThat(result.today.differenceMinutes).isEqualTo(0)

        assertThat(result.thisWeek.contingentHours).isEqualTo(3)
        assertThat(result.thisWeek.contingentMinutes).isEqualTo(0)
        assertThat(result.thisWeek.differenceHours).isEqualTo(-3)
        assertThat(result.thisWeek.differenceMinutes).isEqualTo(0)
    }

    @Test
    fun generateContingentCalendarFor_absenceAndServiceSameDay_marksAbsentWithoutExtraDay() {
        // Given
        val employeeId = 3L
        val now = today
        val start = now.minusYears(1)
        val serviceDate = now.minusDays(1)
        val contingent = Contingent().apply {
            this.start = now.minusMonths(3)
            this.end = null
            this.weeklyMinutes = 2100
        }
        val projections = listOf(
            ServiceCalendarDto(
                id = 9,
                start = serviceDate.atTime(9, 0),
                minutes = 60
            )
        )
        val absences = listOf(serviceDate)

        whenever(contingentService.getAllEntitiesByEmployeeId(employeeId)).thenReturn(listOf(contingent))
        whenever(serviceService.getCalendarServicesByEmployeeIdAndStartAndEnd(employeeId, start, now)).thenReturn(projections)
        whenever(absenceService.getAllEntitiesByEmployeeId(employeeId)).thenReturn(
            absences.map { Absence(absenceDate = it, employeeId = employeeId) }
        )
        whenever(contingentCalculationService.calculateContingentMinutesForWorkdayBy(serviceDate, listOf(contingent)))
            .thenReturn(120.0)
        whenever(contingentCalculationService.calculateContingentMinutesForWorkdayBy(now, listOf(contingent)))
            .thenReturn(120.0)

        // When
        val result = contingentCalendarService.generateContingentCalendarFor(employeeId, now)

        // Then
        assertThat(result.days).hasSize(1)
        val dayInformation = result.days.first()
        assertThat(dayInformation.date).isEqualTo(serviceDate)
        assertThat(dayInformation.absence).isTrue()
        assertThat(dayInformation.executedHours).isEqualTo(1)
        assertThat(dayInformation.executedMinutes).isEqualTo(0)
        assertThat(dayInformation.contingentHours).isEqualTo(2)
        assertThat(dayInformation.contingentMinutes).isEqualTo(0)
        assertThat(dayInformation.differenceHours).isEqualTo(-1)
        assertThat(dayInformation.differenceMinutes).isEqualTo(0)
    }

    @Test
    fun generateContingentCalendarFor_noContingent_returnsZeroContingentTotals() {
        // Given
        val employeeId = 15L
        val now = today
        val start = now.minusYears(1)
        val projections = listOf(
            ServiceCalendarDto(
                id = 12,
                start = now.atTime(8, 0),
                minutes = 61
            )
        )

        whenever(contingentService.getAllEntitiesByEmployeeId(employeeId)).thenReturn(emptyList())
        whenever(serviceService.getCalendarServicesByEmployeeIdAndStartAndEnd(employeeId, start, now)).thenReturn(projections)
        whenever(absenceService.getAllEntitiesByEmployeeId(employeeId)).thenReturn(emptyList())
        whenever(contingentCalculationService.calculateContingentMinutesForWorkdayBy(now, emptyList()))
            .thenReturn(0.0)
        whenever(contingentCalculationService.calculateContingentMinutesFor(any(), any(), eq(emptyList())))
            .thenReturn(0)

        // When
        val result = contingentCalendarService.generateContingentCalendarFor(employeeId, now)

        // Then
        assertThat(result.days).hasSize(1)
        val dayInformation = result.days.first()
        assertThat(dayInformation.date).isEqualTo(now)
        assertThat(dayInformation.executedHours).isEqualTo(1)
        assertThat(dayInformation.executedMinutes).isEqualTo(1)
        assertThat(dayInformation.contingentHours).isEqualTo(0)
        assertThat(dayInformation.contingentMinutes).isEqualTo(0)
        assertThat(dayInformation.differenceHours).isEqualTo(1)
        assertThat(dayInformation.differenceMinutes).isEqualTo(1)

        assertThat(result.today.executedHours).isEqualTo(1)
        assertThat(result.today.executedMinutes).isEqualTo(1)
        assertThat(result.today.contingentHours).isEqualTo(0)
        assertThat(result.today.contingentMinutes).isEqualTo(0)
        assertThat(result.today.differenceHours).isEqualTo(1)
        assertThat(result.today.differenceMinutes).isEqualTo(1)
    }

    @Test
    fun generateContingentCalendarFor_absenceWithServices_excludesDayFromWeekAndMonthTotals() {
        // Given: Mo und Di je 2 h erfüllt, Mi (heute) abwesend mit 1 h Leistung; Soll 2 h je Werktag
        val employeeId = 5L
        val now = today
        val start = now.minusYears(1)
        val monday = now.minusDays(2)
        val tuesday = now.minusDays(1)
        val contingent = Contingent().apply {
            this.start = now.minusMonths(3)
            this.end = null
            this.weeklyMinutes = 600
        }
        val projections = listOf(
            ServiceCalendarDto(id = 1, start = monday.atTime(9, 0), minutes = 120),
            ServiceCalendarDto(id = 2, start = tuesday.atTime(9, 0), minutes = 120),
            ServiceCalendarDto(id = 3, start = now.atTime(9, 0), minutes = 60)
        )

        whenever(contingentService.getAllEntitiesByEmployeeId(employeeId)).thenReturn(listOf(contingent))
        whenever(serviceService.getCalendarServicesByEmployeeIdAndStartAndEnd(employeeId, start, now)).thenReturn(projections)
        whenever(absenceService.getAllEntitiesByEmployeeId(employeeId)).thenReturn(
            listOf(Absence(absenceDate = now, employeeId = employeeId))
        )
        listOf(monday, tuesday, now).forEach { date ->
            whenever(contingentCalculationService.calculateContingentMinutesForWorkdayBy(eq(date), eq(listOf(contingent))))
                .thenReturn(120.0)
        }
        whenever(contingentCalculationService.calculateContingentMinutesFor(eq(monday), eq(now), eq(listOf(contingent))))
            .thenReturn(360)
        whenever(contingentCalculationService.calculateContingentMinutesFor(eq(now.withDayOfMonth(1)), eq(now), eq(listOf(contingent))))
            .thenReturn(960)

        // When
        val result = contingentCalendarService.generateContingentCalendarFor(employeeId, now)

        // Then: Abwesenheitstag bleibt ein Eintrag (mit erfasster Zeit), zählt aber weder zum Soll noch zu Geleistet
        assertThat(result.days).hasSize(3)
        assertThat(result.days.first { it.date == now }.absence).isTrue()

        assertThat(result.thisWeek.executedHours).isEqualTo(4)
        assertThat(result.thisWeek.executedMinutes).isEqualTo(0)
        assertThat(result.thisWeek.contingentHours).isEqualTo(4)
        assertThat(result.thisWeek.contingentMinutes).isEqualTo(0)
        assertThat(result.thisWeek.differenceHours).isEqualTo(0)
        assertThat(result.thisWeek.differenceMinutes).isEqualTo(0)

        assertThat(result.thisMonth.executedHours).isEqualTo(4)
        assertThat(result.thisMonth.contingentHours).isEqualTo(14)

        assertThat(result.today.executedHours).isEqualTo(0)
        assertThat(result.today.contingentHours).isEqualTo(0)
    }

    @Test
    fun generateContingentCalendarFor_pastWorkdaysWithoutServicesOrAbsence_areReturnedWithTargetAndNoExecution() {
        // Given: heute Mittwoch 11.03.2026; Do 05.03. abwesend, Fr 06.03. mit Leistung, Mo 09. und Di 10.03. ohne alles
        val employeeId = 21L
        val now = today
        val start = now.minusYears(1)
        val contingent = Contingent().apply {
            this.start = now.minusYears(2)
            this.end = null
            this.weeklyMinutes = 600
        }
        val absenceDate = LocalDate.of(2026, 3, 5)
        val serviceDate = LocalDate.of(2026, 3, 6)

        whenever(contingentService.getAllEntitiesByEmployeeId(employeeId)).thenReturn(listOf(contingent))
        whenever(serviceService.getCalendarServicesByEmployeeIdAndStartAndEnd(employeeId, start, now)).thenReturn(
            listOf(ServiceCalendarDto(id = 1, start = serviceDate.atTime(9, 0), minutes = 30))
        )
        whenever(absenceService.getAllEntitiesByEmployeeId(employeeId)).thenReturn(listOf(Absence(absenceDate = absenceDate, employeeId = employeeId)))
        whenever(contingentCalculationService.calculateContingentMinutesForWorkdayBy(any(), any())).thenAnswer {
            val date = it.arguments[0] as LocalDate
            if (date.dayOfWeek.value >= 6) 0.0 else 120.0
        }
        whenever(contingentCalculationService.calculateContingentMinutesFor(any(), any(), any())).thenReturn(0)

        // When
        val result = contingentCalendarService.generateContingentCalendarFor(employeeId, now)

        // Then
        val byDate = result.days.associateBy { it.date }
        listOf(LocalDate.of(2026, 3, 9), LocalDate.of(2026, 3, 10)).forEach { date ->
            val day = byDate.getValue(date)
            assertThat(day.absence).isFalse()
            assertThat(day.executedHours * 60 + day.executedMinutes).isEqualTo(0)
            assertThat(day.contingentHours).isEqualTo(2)
            assertThat(day.executedPercentage).isEqualTo(0.0)
        }
        assertThat(byDate.getValue(absenceDate).absence).isTrue()
        assertThat(byDate.getValue(serviceDate).executedMinutes).isEqualTo(30)
        assertThat(byDate).doesNotContainKeys(LocalDate.of(2026, 3, 7), LocalDate.of(2026, 3, 8), now)
        assertThat(result.days.map { it.date }).doesNotHaveDuplicates()
    }
}
