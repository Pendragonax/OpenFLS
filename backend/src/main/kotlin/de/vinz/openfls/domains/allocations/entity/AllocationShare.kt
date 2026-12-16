package de.vinz.openfls.domains.allocations.entity

import jakarta.persistence.*

/** Ganzer Prozentanteil (1–100) einer Mitarbeiter:in an einem [AllocationSet]. */
@Entity
@Table(name = "allocation_shares")
class AllocationShare(
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    var id: Long = 0,

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "allocation_set_id", nullable = false)
    var allocationSet: AllocationSet? = null,

    @Column(name = "employee_id", nullable = false)
    var employeeId: Long = 0,

    @Column(nullable = false)
    var percent: Int = 0
) {
    override fun equals(other: Any?): Boolean {
        if (this === other) return true
        if (other !is AllocationShare) return false
        return id != 0L && id == other.id
    }

    override fun hashCode(): Int = id.hashCode()
}
