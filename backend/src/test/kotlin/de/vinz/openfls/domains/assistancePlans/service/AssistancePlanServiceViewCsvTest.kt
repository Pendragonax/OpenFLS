package de.vinz.openfls.domains.assistancePlans.service

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class AssistancePlanServiceViewCsvTest {

    @Test
    fun hasNoHeaderAndUsesSemicolonAndNewlines() {
        assertThat(AssistancePlanServiceViewCsv.format(listOf(listOf("1", "AL", "60", "ErMu"), listOf("2", "", "0", "")))).isEqualTo("1;AL;60;ErMu\n2;;0;")
    }

    @Test
    fun numbersGetADecimalCommaAndTheCellIsQuoted() {
        assertThat(AssistancePlanServiceViewCsv.format(listOf(listOf("1.5", "x")))).isEqualTo("\"1,5\";x")
    }

    @Test
    fun cellsWithSpecialCharactersAreQuotedAndQuotesDoubled() {
        assertThat(AssistancePlanServiceViewCsv.format(listOf(listOf("a;b", "c\"d", "e\nf", "g,h")))).isEqualTo("\"a;b\";\"c\"\"d\";\"e\nf\";\"g,h\"")
    }
}
