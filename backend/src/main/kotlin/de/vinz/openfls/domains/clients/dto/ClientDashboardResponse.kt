package de.vinz.openfls.domains.clients.dto

import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanPreviewResponse
import de.vinz.openfls.domains.clientTasks.dto.ClientTaskResponse
import de.vinz.openfls.domains.documents.dto.CrisisPlanResponse
import de.vinz.openfls.domains.services.dto.ClientLatestServiceResponse
import de.vinz.openfls.domains.services.dto.ClientWeeklyMinutesResponse

/**
 * Everything the client dashboard shows on one page. Each section carries its own
 * access state so that missing permissions are visible instead of looking like
 * missing data.
 */
data class ClientDashboardResponse(
    val clientId: Long,
    val firstName: String,
    val lastName: String,
    val archived: Boolean,
    val institutionId: Long,
    val institutionName: String,
    val favorite: Boolean,
    val canModifyClient: Boolean,
    val canWriteEntries: Boolean,

    val assistancePlanAccess: ClientDashboardAccess,
    val currentAssistancePlan: AssistancePlanPreviewResponse?,
    val assistancePlanCount: Int,

    val servicesAccess: ClientDashboardAccess,
    val latestServices: List<ClientLatestServiceResponse>,
    /** Tage seit der letzten sichtbaren Leistung, `null` ohne Leistung oder ohne Leserecht. */
    val daysSinceLastService: Long?,
    /** Nur für nicht archivierte Klient:innen mit laufendem Hilfeplan, sonst NONE. */
    val serviceStaleness: ClientServiceStaleness,
    /** Mitarbeitende, die im laufenden Plan dokumentiert haben; leer ohne laufenden Plan oder ohne Leserecht. */
    val team: List<ClientTeamMemberResponse>,
    val weeklyMinutes: List<ClientWeeklyMinutesResponse>,

    val tasks: List<ClientTaskResponse>,
    val openTaskCount: Int,

    /** Zustand des Krisenplans (ohne Inhalt); für archivierte Klient:innen `NONE`. */
    val crisisPlan: CrisisPlanResponse
)
