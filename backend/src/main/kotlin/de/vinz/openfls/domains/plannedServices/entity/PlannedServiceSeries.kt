package de.vinz.openfls.domains.plannedServices.entity

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.plannedServices.PlannedServiceRecurrenceType
import jakarta.persistence.*
import java.time.LocalDate
import java.time.LocalTime

/**
 * Wiederholungsregel einer Serie. Die Termine werden einzeln gespeichert (`PlannedService`); Uhrzeiten sind Ortszeit,
 * daher verschiebt die Sommer-/Winterzeit sie nicht.
 */
@Entity
@Table(name = "planned_service_series")
class PlannedServiceSeries(
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    var id: Long = 0,

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assistance_plan_id", nullable = false)
    var assistancePlan: AssistancePlan? = null,

    @Enumerated(EnumType.STRING)
    @Column(name = "recurrence_type", nullable = false, length = 16)
    var recurrenceType: PlannedServiceRecurrenceType = PlannedServiceRecurrenceType.NONE,

    @Column(name = "interval_count", nullable = false)
    var intervalCount: Int = 1,

    /** Wochentage als Bitmaske (Montag = Bit 0), nur bei WEEKLY relevant. */
    @Column(name = "weekdays_mask", nullable = false)
    var weekdaysMask: Int = 0,

    @Column(name = "series_start", nullable = false)
    var seriesStart: LocalDate = LocalDate.now(),

    @Column(name = "series_until", nullable = false)
    var seriesUntil: LocalDate = LocalDate.now(),

    /** Beide leer = Serie ohne Uhrzeit. */
    @Column(name = "start_time")
    var startTime: LocalTime? = null,

    @Column(name = "end_time")
    var endTime: LocalTime? = null
)
