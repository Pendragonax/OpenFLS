package de.vinz.openfls.common.web

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.BeforeEach
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.context.annotation.Import
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.setup.MockMvcBuilders
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.context.WebApplicationContext
import org.springframework.web.servlet.config.annotation.EnableWebMvc

@SpringJUnitWebConfig(WebConfigurationWebMvcTest.TestConfig::class)
class WebConfigurationWebMvcTest {

    @Configuration
    @EnableWebMvc
    @Import(WebConfiguration::class)
    class TestConfig {
        @Bean
        fun pingController() = PingController()
    }

    @RestController
    class PingController {
        @GetMapping("/ping")
        fun ping() = "pong"
    }

    private lateinit var mockMvc: MockMvc

    @BeforeEach
    fun setUp(context: WebApplicationContext) {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).build()
    }

    @Test
    fun get_restController_isServedUnderApiPrefix() {
        val result = mockMvc.get("/api/ping").andReturn()

        assertThat(result.response.status).isEqualTo(200)
        assertThat(result.response.contentAsString).isEqualTo("pong")
    }

    @Test
    fun get_angularDeepLink_returnsIndexHtml() {
        val result = mockMvc.get("/clients/5").andReturn()

        assertThat(result.response.status).isEqualTo(200)
        assertThat(result.response.contentAsString).contains("test-index")
    }

    @Test
    fun get_root_returnsIndexHtml() {
        val result = mockMvc.get("/index.html").andReturn()

        assertThat(result.response.status).isEqualTo(200)
    }

    @Test
    fun get_unknownApiPath_returnsNotFound() {
        val result = mockMvc.get("/api/unknown").andReturn()

        assertThat(result.response.status).isEqualTo(404)
    }

    @Test
    fun get_missingAssetWithExtension_returnsNotFound() {
        val result = mockMvc.get("/missing.js").andReturn()

        assertThat(result.response.status).isEqualTo(404)
    }

    @Test
    fun get_hashedV2Asset_isCachedImmutable() {
        val result = mockMvc.get("/v2/assets/app-abc123.js").andReturn()

        assertThat(result.response.status).isEqualTo(200)
        assertThat(result.response.getHeader("Cache-Control")).contains("max-age=31536000", "immutable")
    }

    @Test
    fun get_serviceWorker_isRevalidatedEveryTime() {
        val result = mockMvc.get("/v2/sw.js").andReturn()

        assertThat(result.response.status).isEqualTo(200)
        assertThat(result.response.getHeader("Cache-Control")).isEqualTo("no-cache")
    }

    @Test
    fun get_indexHtml_isRevalidatedEveryTime() {
        val result = mockMvc.get("/index.html").andReturn()

        assertThat(result.response.getHeader("Cache-Control")).isEqualTo("no-cache")
    }
}
