package de.vinz.openfls.domains.assistancePlans.entity

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.EnumType
import jakarta.persistence.Enumerated
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Table
import java.time.LocalDateTime

enum class AssistancePlanAuditAction { CREATE, UPDATE, DELETE }

/** Worauf sich ein Eintrag bezieht: der Plan selbst, seine Stunden, ein Ziel oder die Stunden eines Ziels. */
enum class AssistancePlanAuditSubject { PLAN, PLAN_HOUR, GOAL, GOAL_HOUR }

/**
 * Ein Eintrag je geänderter Angabe (Feld) eines Hilfeplans oder Ziels. Werte stehen als lesbarer Text
 * (Namen statt Ids, Wochenminuten als h:mm), damit die Historie auch nach dem Löschen von Stammdaten lesbar bleibt.
 */
@Entity
@Table(name = "assistance_plan_audit_logs")
class AssistancePlanAuditLog(
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    var id: Long = 0,

    @Column(name = "assistance_plan_id", nullable = false)
    var assistancePlanId: Long = 0,

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    var action: AssistancePlanAuditAction = AssistancePlanAuditAction.UPDATE,

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    var subject: AssistancePlanAuditSubject = AssistancePlanAuditSubject.PLAN,

    /** Titel des Ziels bzw. Stundentyp der Stunden. */
    @Column(name = "subject_label", length = 255)
    var subjectLabel: String? = null,

    @Column(length = 32)
    var field: String? = null,

    @Column(name = "before_value", length = 1024)
    var beforeValue: String? = null,

    @Column(name = "after_value", length = 1024)
    var afterValue: String? = null,

    @Column(name = "changed_at", nullable = false)
    var changedAt: LocalDateTime = LocalDateTime.MIN,

    @Column(nullable = false, length = 128)
    var actor: String = "system"
)
