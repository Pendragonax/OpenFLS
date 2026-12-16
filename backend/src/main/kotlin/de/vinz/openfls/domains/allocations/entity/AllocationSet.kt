package de.vinz.openfls.domains.allocations.entity

import jakarta.persistence.*
import java.time.LocalDate

/**
 * Zuteilungsstand eines Hilfeplans: gilt ab [validFrom], bis ein neuerer Stand desselben Plans gilt oder der Plan endet.
 * Die Prozente seiner [shares] ergeben immer genau 100.
 */
@Entity
@Table(name = "allocation_sets")
class AllocationSet(
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    var id: Long = 0,

    @Column(name = "assistance_plan_id", nullable = false)
    var assistancePlanId: Long = 0,

    @Column(name = "valid_from", nullable = false)
    var validFrom: LocalDate = LocalDate.now(),

    @OneToMany(mappedBy = "allocationSet", cascade = [CascadeType.ALL], orphanRemoval = true, fetch = FetchType.LAZY)
    var shares: MutableSet<AllocationShare> = mutableSetOf()
) {
    override fun equals(other: Any?): Boolean {
        if (this === other) return true
        if (other !is AllocationSet) return false
        return id != 0L && id == other.id
    }

    override fun hashCode(): Int = id.hashCode()
}
