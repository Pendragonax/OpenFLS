package de.vinz.openfls.domains.plannedServices.entity

import de.vinz.openfls.domains.plannedServices.PlannedServiceAuditAction
import jakarta.persistence.*
import java.time.LocalDateTime

/** Je Aktion ein Eintrag (bei Serien nicht je Termin): Umfang steht in `occurrenceCount` und dem Zeitraum erster bis letzter Termin. */
@Entity
@Table(name = "planned_service_audit_logs")
class PlannedServiceAuditLog(
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    var id: Long = 0,

    @Column(name = "series_id", nullable = false)
    var seriesId: Long = 0,

    @Column(name = "planned_service_id")
    var plannedServiceId: Long? = null,

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    var action: PlannedServiceAuditAction = PlannedServiceAuditAction.CREATE,

    @Column(name = "changed_at", nullable = false)
    var changedAt: LocalDateTime = LocalDateTime.MIN,

    @Column(nullable = false, length = 128)
    var actor: String = "system",

    @Column(nullable = false, length = 64)
    var title: String = "",

    @Column(name = "first_start", nullable = false)
    var firstStart: LocalDateTime = LocalDateTime.MIN,

    @Column(name = "last_start", nullable = false)
    var lastStart: LocalDateTime = LocalDateTime.MIN,

    @Column(name = "occurrence_count", nullable = false)
    var occurrenceCount: Int = 0
)
