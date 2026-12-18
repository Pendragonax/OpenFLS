package de.vinz.openfls.domains.institutions.entity

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.contingents.entity.Contingent
import de.vinz.openfls.domains.goals.entity.Goal
import de.vinz.openfls.domains.permissions.entity.Permission
import de.vinz.openfls.domains.services.entity.Service
import jakarta.persistence.*
import jakarta.validation.constraints.Email
import jakarta.validation.constraints.NotEmpty

@Entity
@Table(name = "institutions")
class Institution(
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        var id: Long? = null,

        @field:NotEmpty(message = "Bitte geben sie einen Vornamen an")
        @Column(length = 64)
        var name: String = "",

        @Column(length = 32)
        var phonenumber: String = "",

        @field:Email
        @Column(length = 64)
        var email: String = "",

        @OneToMany(
                mappedBy = "institution",
                cascade = [CascadeType.ALL],
                orphanRemoval = true,
                fetch = FetchType.LAZY)
        var permissions: MutableSet<Permission> = mutableSetOf(),

        @OneToMany(
                mappedBy = "institution",
                cascade = [CascadeType.REMOVE],
                fetch = FetchType.LAZY)
        var contingents: MutableSet<Contingent>? = null,

        @OneToMany(
                mappedBy = "institution",
                fetch = FetchType.LAZY
        )
        var assistancePlans: MutableSet<AssistancePlan>? = null,

        @OneToMany(
                mappedBy = "institution",
                fetch = FetchType.LAZY
        )
        var goals: MutableSet<Goal> = mutableSetOf(),

        @OneToMany(
                mappedBy = "institution",
                cascade = [CascadeType.PERSIST, CascadeType.MERGE, CascadeType.REFRESH, CascadeType.DETACH],
                fetch = FetchType.LAZY)
        var services: MutableSet<Service> = mutableSetOf(),

        /** Zuteilungen (Hilfeplan-Anteile je Mitarbeiter:in) für diesen Bereich verwenden. */
        @Column(name = "allocation_enabled", nullable = false)
        var allocationEnabled: Boolean = true,

        /** Zu planende Stunden mit Abwesenheitsfaktor rechnen (sonst nur genehmigte Stunden). */
        @Column(name = "allocation_factor_enabled", nullable = false)
        var allocationFactorEnabled: Boolean = true,

        @Column(name = "allocation_planned_vacation_days", nullable = false)
        var allocationPlannedVacationDays: Int = 30,

        @Column(name = "allocation_planned_sick_days", nullable = false)
        var allocationPlannedSickDays: Int = 15,

        /** Differenz zwischen Kontingent und Zuteilung in Wochenminuten, ab der sie als „übrig“ bzw. „überschritten“ gilt. */
        @Column(name = "allocation_threshold_minutes", nullable = false)
        var allocationThresholdMinutes: Int = 30,

        /** Abweichung der Wochenplanung (Soll gegen Geleistet plus offen Geplant) in Wochenminuten, ab der sie als zu wenig bzw. zu viel gilt. */
        @Column(name = "allocation_coverage_threshold_minutes", nullable = false)
        var allocationCoverageThresholdMinutes: Int = 30
) {
        override fun equals(other: Any?): Boolean {
                if (this === other) return true
                if (other !is Institution) return false
                return id == other.id
        }

        override fun hashCode(): Int {
                return id?.hashCode() ?: 0
        }

}
