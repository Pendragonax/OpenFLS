package de.vinz.openfls.domains.assistancePlans.service

import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanServiceViewResult
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanServiceViewType
import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.services.service.ServiceService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.YearMonth

/**
 * Monatsansichten der Leistungen eines Hilfeplans (CSV-Export). Berücksichtigt nur Leistungen, die die
 * Person sehen darf: Admin, eigene Leistungen oder Leserecht im Bereich der Leistung.
 */
@Service
class AssistancePlanServiceViewService(
    private val assistancePlanService: AssistancePlanService,
    private val serviceService: ServiceService,
    private val employeeService: EmployeeService
) {

    @Transactional(readOnly = true)
    fun getServiceView(
        assistancePlanId: Long,
        type: AssistancePlanServiceViewType,
        year: Int,
        month: Int,
        employeeId: Long,
        readableInstitutionIds: List<Long>,
        isAdmin: Boolean
    ): AssistancePlanServiceViewResult {
        val plan = assistancePlanService.getEntityById(assistancePlanId) ?: return AssistancePlanServiceViewResult.NotFound
        if (month !in 1..12) return AssistancePlanServiceViewResult.InvalidMonth

        val employees = employeeService.getAllEntities()
        val services = serviceService
            .getAllEntitiesVisibleByAssistancePlanId(assistancePlanId, employeeId, readableInstitutionIds, isAdmin)
            .map { service ->
                ServiceViewEntry(
                    start = service.start,
                    end = service.end,
                    title = service.title,
                    content = service.content,
                    minutes = service.minutes,
                    employeeId = service.employee?.id ?: 0,
                    categories = service.categorys.map { ServiceViewCategory(it.title, it.shortcut) }
                )
            }

        val rows = AssistancePlanServiceViewCalculator.calculate(
            type = type,
            month = YearMonth.of(year, month),
            sponsorId = plan.sponsor?.id ?: 0,
            services = services,
            employees = employees.map { ServiceViewEmployee(it.id ?: 0, it.firstname, it.lastname) },
            unprofessionals = employees.flatMap { employee ->
                employee.unprofessionals.orEmpty().map {
                    ServiceViewUnprofessional(employee.id ?: 0, it.id?.sponsorId ?: 0, it.end)
                }
            }
        )
        return if (rows.isEmpty()) AssistancePlanServiceViewResult.Empty
        else AssistancePlanServiceViewResult.Success(AssistancePlanServiceViewCsv.format(rows))
    }
}
