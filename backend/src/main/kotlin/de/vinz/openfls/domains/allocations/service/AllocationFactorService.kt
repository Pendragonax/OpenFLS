package de.vinz.openfls.domains.allocations.service

import de.vinz.openfls.common.time.DateService
import de.vinz.openfls.domains.allocations.dto.AllocationFactorResponse
import de.vinz.openfls.domains.institutions.dto.InstitutionAllocationSettingsResponse
import org.springframework.stereotype.Service
import java.time.LocalDate

/**
 * Planungsfaktor: Ein Hilfeplan hat keine Abwesenheit, Mitarbeitende schon. Damit ihre Anwesenheitswochen die
 * Abwesenheit auffangen, gilt Faktor = Arbeitstage ÷ (Arbeitstage − geplante Urlaubs- und Krankheitstage).
 * Arbeitstage sind Montag bis Freitag ohne hessische Feiertage.
 */
@Service
class AllocationFactorService {

    fun getFactorByYear(year: Int, settings: InstitutionAllocationSettingsResponse): AllocationFactorResponse {
        val workdays = DateService.calculateWorkdaysInHesseBetween(LocalDate.of(year, 1, 1), LocalDate.of(year, 12, 31))
        val plannedAbsenceDays = settings.plannedVacationDays + settings.plannedSickDays
        val presentDays = workdays - plannedAbsenceDays
        val factor = if (!settings.factorEnabled || presentDays <= 0) 1.0 else workdays.toDouble() / presentDays
        return AllocationFactorResponse(
            applied = settings.factorEnabled && presentDays > 0,
            year = year,
            factor = factor,
            workdays = workdays,
            plannedAbsenceDays = plannedAbsenceDays
        )
    }
}
