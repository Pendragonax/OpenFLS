package de.vinz.openfls.domains.allocations.entity

import jakarta.persistence.*
import java.time.LocalDate
import java.time.LocalDateTime

/** Ein Eintrag je Person, deren Anteil sich mit einem gespeicherten Zuteilungsstand geändert hat. */
@Entity
@Table(name = "allocation_audit_logs")
class AllocationAuditLog(
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    var id: Long = 0,

    @Column(name = "assistance_plan_id", nullable = false)
    var assistancePlanId: Long = 0,

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    var action: AllocationAuditAction = AllocationAuditAction.CHANGED,

    @Column(name = "valid_from", nullable = false)
    var validFrom: LocalDate = LocalDate.MIN,

    /** Name zum Zeitpunkt der Änderung, damit der Verlauf auch nach Umbenennungen lesbar bleibt. */
    @Column(name = "employee_name", nullable = false, length = 255)
    var employeeName: String = "",

    @Column(name = "before_percent")
    var beforePercent: Int? = null,

    @Column(name = "after_percent")
    var afterPercent: Int? = null,

    @Column(name = "changed_at", nullable = false)
    var changedAt: LocalDateTime = LocalDateTime.MIN,

    @Column(nullable = false, length = 128)
    var actor: String = "system"
)
