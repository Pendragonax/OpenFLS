package de.vinz.openfls.domains.assistancePlans.service

import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanServiceViewResult
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanServiceViewType
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.categories.entity.Category
import de.vinz.openfls.domains.employees.entity.Employee
import de.vinz.openfls.domains.employees.entity.Unprofessional
import de.vinz.openfls.domains.employees.entity.UnprofessionalKey
import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.services.entity.Service
import de.vinz.openfls.domains.services.service.ServiceService
import de.vinz.openfls.domains.sponsors.entity.Sponsor
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.mockito.Mock
import org.mockito.junit.jupiter.MockitoExtension
import org.mockito.kotlin.whenever
import java.time.LocalDateTime

@ExtendWith(MockitoExtension::class)
class AssistancePlanServiceViewServiceTest {

    @Mock lateinit var assistancePlanService: AssistancePlanService
    @Mock lateinit var serviceService: ServiceService
    @Mock lateinit var employeeService: EmployeeService

    private lateinit var service: AssistancePlanServiceViewService

    @BeforeEach
    fun setUp() {
        service = AssistancePlanServiceViewService(assistancePlanService, serviceService, employeeService)
    }

    private fun view(type: AssistancePlanServiceViewType, month: Int = 2) =
        service.getServiceView(5, type, 2026, month, employeeId = 1, readableInstitutionIds = listOf(10), isAdmin = false)

    @Test
    fun unknownAssistancePlan_returnsNotFound() {
        whenever(assistancePlanService.getEntityById(5)).thenReturn(null)

        assertThat(view(AssistancePlanServiceViewType.TOTAL)).isEqualTo(AssistancePlanServiceViewResult.NotFound)
    }

    @Test
    fun invalidMonth_returnsInvalidMonth() {
        whenever(assistancePlanService.getEntityById(5)).thenReturn(AssistancePlan(id = 5))

        assertThat(view(AssistancePlanServiceViewType.TOTAL, month = 13)).isEqualTo(AssistancePlanServiceViewResult.InvalidMonth)
    }

    @Test
    fun buildsTheViewFromVisibleServicesAndTheUnprofessionalEntriesOfTheSponsor() {
        val sponsor = Sponsor(id = 7, name = "Jugendamt")
        whenever(assistancePlanService.getEntityById(5)).thenReturn(AssistancePlan(id = 5, sponsor = sponsor))
        val erika = Employee(id = 1, firstname = "Erika", lastname = "Muster")
        val paul = Employee(id = 2, firstname = "Paul", lastname = "Alt")
        paul.unprofessionals = mutableSetOf(Unprofessional(id = UnprofessionalKey(2, 7), end = null))
        whenever(employeeService.getAllEntities()).thenReturn(listOf(erika, paul))
        val category = Category(id = 1, title = "Alltag", shortcut = "AL")
        whenever(serviceService.getAllEntitiesVisibleByAssistancePlanId(5, 1, listOf(10), false)).thenReturn(
            listOf(
                Service(start = LocalDateTime.of(2026, 2, 3, 9, 0), end = LocalDateTime.of(2026, 2, 3, 10, 0), minutes = 60, employee = erika, categorys = mutableSetOf(category)),
                Service(start = LocalDateTime.of(2026, 2, 3, 11, 0), end = LocalDateTime.of(2026, 2, 3, 11, 30), minutes = 30, employee = paul)
            )
        )

        val total = (view(AssistancePlanServiceViewType.TOTAL) as AssistancePlanServiceViewResult.Success).csv.lines()
        val nonProfessional = (view(AssistancePlanServiceViewType.NON_PROFESSIONAL) as AssistancePlanServiceViewResult.Success).csv.lines()

        assertThat(total[2]).isEqualTo("3;AL;90;\"ErMu,PaAl\"")
        assertThat(nonProfessional[2]).isEqualTo("3;;30;PaAl")
    }

    @Test
    fun aMonthWithoutRowsIsReportedAsEmpty() {
        whenever(assistancePlanService.getEntityById(5)).thenReturn(AssistancePlan(id = 5, sponsor = Sponsor(id = 7, name = "Jugendamt")))
        whenever(employeeService.getAllEntities()).thenReturn(emptyList())
        whenever(serviceService.getAllEntitiesVisibleByAssistancePlanId(5, 1, listOf(10), false)).thenReturn(emptyList())

        assertThat(view(AssistancePlanServiceViewType.DETAILED)).isEqualTo(AssistancePlanServiceViewResult.Empty)
    }
}
