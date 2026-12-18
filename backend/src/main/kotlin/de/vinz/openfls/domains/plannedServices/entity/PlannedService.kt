package de.vinz.openfls.domains.plannedServices.entity

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.categories.entity.Category
import de.vinz.openfls.domains.clients.entity.Client
import de.vinz.openfls.domains.employees.entity.Employee
import de.vinz.openfls.domains.goals.entity.Goal
import de.vinz.openfls.domains.hourTypes.entity.HourType
import de.vinz.openfls.domains.institutions.entity.Institution
import de.vinz.openfls.domains.plannedServices.PlannedServiceStatus
import de.vinz.openfls.domains.services.entity.Service
import jakarta.persistence.*
import java.time.LocalDate
import java.time.LocalDateTime

/** Ein einzelner geplanter Termin. Klient:in und Bereich folgen dem Hilfeplan und werden für Abfragen mitgespeichert. */
@Entity
@Table(name = "planned_services")
class PlannedService(
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    var id: Long = 0,

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "series_id", nullable = false)
    var series: PlannedServiceSeries? = null,

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assistance_plan_id", nullable = false)
    var assistancePlan: AssistancePlan? = null,

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "client_id", nullable = false)
    var client: Client? = null,

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "institution_id", nullable = false)
    var institution: Institution? = null,

    /** Termintag; immer gesetzt. Ohne Uhrzeit wird sie erst bei der Übernahme festgelegt. */
    @Column(name = "planned_date", nullable = false)
    var plannedDate: LocalDate = LocalDate.now(),

    /** Beginn und Ende gehören zusammen: beide gesetzt oder beide leer (Termin ohne Uhrzeit). */
    @Column
    var start: LocalDateTime? = null,

    @Column
    var end: LocalDateTime? = null,

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    var status: PlannedServiceStatus = PlannedServiceStatus.OPEN,

    @Column(nullable = false, length = 64)
    var title: String = "",

    @Column(nullable = false, length = 1024)
    var content: String = "",

    @Column(name = "group_service", nullable = false)
    var groupService: Boolean = false,

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "hour_type_id")
    var hourType: HourType? = null,

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assigned_employee_id")
    var assignedEmployee: Employee? = null,

    /** Die bei der Übernahme erfasste Leistung; gesetzt genau dann, wenn der Status TAKEN_OVER ist. */
    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "taken_over_service_id")
    var takenOverService: Service? = null,

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(
        name = "planned_service_goals",
        joinColumns = [JoinColumn(name = "planned_service_id")],
        inverseJoinColumns = [JoinColumn(name = "goal_id")]
    )
    var goals: MutableSet<Goal> = mutableSetOf(),

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(
        name = "planned_service_categories",
        joinColumns = [JoinColumn(name = "planned_service_id")],
        inverseJoinColumns = [JoinColumn(name = "category_id")]
    )
    var categories: MutableSet<Category> = mutableSetOf()
) {
    override fun equals(other: Any?): Boolean {
        if (this === other) return true
        if (other !is PlannedService) return false
        return id != 0L && id == other.id
    }

    override fun hashCode(): Int = id.hashCode()
}
