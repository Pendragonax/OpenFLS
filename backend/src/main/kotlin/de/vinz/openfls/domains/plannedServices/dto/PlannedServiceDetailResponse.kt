package de.vinz.openfls.domains.plannedServices.dto

import de.vinz.openfls.domains.plannedServices.PlannedServiceRecurrenceType
import de.vinz.openfls.domains.plannedServices.entity.PlannedServiceSeries
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalTime

/** Ein Termin samt Wiederholungsregel seiner Serie (für das Bearbeiten). */
data class PlannedServiceDetailResponse(
    val plannedService: PlannedServiceResponse,
    val series: PlannedServiceSeriesInfoResponse
)

data class PlannedServiceSeriesInfoResponse(
    val id: Long,
    val recurrenceType: PlannedServiceRecurrenceType,
    val intervalCount: Int,
    val weekdays: List<DayOfWeek>,
    val seriesStart: LocalDate,
    val seriesUntil: LocalDate,
    val startTime: LocalTime?,
    val endTime: LocalTime?
) {
    companion object {
        fun from(series: PlannedServiceSeries) = PlannedServiceSeriesInfoResponse(
            id = series.id,
            recurrenceType = series.recurrenceType,
            intervalCount = series.intervalCount,
            weekdays = DayOfWeek.entries.filter { series.weekdaysMask and (1 shl (it.value - 1)) != 0 },
            seriesStart = series.seriesStart,
            seriesUntil = series.seriesUntil,
            startTime = series.startTime,
            endTime = series.endTime
        )
    }
}
