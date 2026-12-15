package de.vinz.openfls.logging

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.LoggerContext
import com.fasterxml.jackson.databind.ObjectMapper
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterAll
import org.junit.jupiter.api.Test
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.jdbc.DataSourceBuilder
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Import
import org.springframework.context.annotation.Primary
import org.springframework.test.context.TestPropertySource
import javax.sql.DataSource
import org.springframework.boot.test.web.server.LocalServerPort
import org.springframework.messaging.converter.MappingJackson2MessageConverter
import org.springframework.messaging.simp.stomp.StompFrameHandler
import org.springframework.messaging.simp.stomp.StompHeaders
import org.springframework.messaging.simp.stomp.StompSession
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm
import org.springframework.security.oauth2.jwt.JwsHeader
import org.springframework.security.oauth2.jwt.JwtClaimsSet
import org.springframework.security.oauth2.jwt.JwtEncoder
import org.springframework.security.oauth2.jwt.JwtEncoderParameters
import org.springframework.web.socket.WebSocketHttpHeaders
import org.springframework.web.socket.client.standard.StandardWebSocketClient
import org.springframework.web.socket.messaging.WebSocketStompClient
import java.lang.reflect.Type
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.nio.file.Files
import java.nio.file.Path
import java.time.Instant
import java.time.LocalDate
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit

/**
 * Prueft die echte Logging-Konfiguration (`logback-spring.xml`) im laufenden Kontext: JSON-Dateien,
 * `user_id` im Audit-Log, Admin-API, sicheres Loeschen und den Live-Weg per STOMP-WebSocket.
 */
@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = [
        "logging.config=classpath:logback-spring.xml",
        "jwt.private-key=classpath:private.key",
        "jwt.public-key=classpath:public.key",
        "openfls.mysql.user-file=\${java.io.tmpdir}/openfls-it-db-user",
        "openfls.mysql.password-file=\${java.io.tmpdir}/openfls-it-db-password",
        // Feste Stelle im Build-Verzeichnis: ein Test-Property schlaegt die Werte aus application.properties.
        "openfls.logging.directory=build/logging-it",
        "spring.flyway.enabled=false",
        "spring.jpa.hibernate.ddl-auto=create-drop",
    ],
)
// Die Test-application.properties ersetzt die der Anwendung; deren Werte (Standardwerte der Platzhalter) werden hier ergaenzt.
@TestPropertySource(locations = ["file:src/main/resources/application.properties"])
@Import(LoggingIntegrationTest.TestDatabase::class)
class LoggingIntegrationTest {

    /** Die Anwendung baut immer eine MySQL-DataSource; im Test uebernimmt eine In-Memory-H2-Datenbank. */
    @TestConfiguration
    class TestDatabase {
        @Bean
        @Primary
        fun testDataSource(): DataSource = DataSourceBuilder.create()
            .url("jdbc:h2:mem:logging-it;DB_CLOSE_DELAY=-1;MODE=MySQL").driverClassName("org.h2.Driver").username("sa").password("").build()
    }

    @LocalServerPort
    private var port: Int = 0

    @Autowired
    private lateinit var jwtEncoder: JwtEncoder

    private val mapper = ObjectMapper()
    private val http = HttpClient.newHttpClient()

    private fun token(roles: String = "ADMIN", id: String = "7"): String {
        val now = Instant.now()
        val claims = JwtClaimsSet.builder().issuer("openfls").issuedAt(now).expiresAt(now.plusSeconds(600))
            .subject("integration").claim("roles", roles).claim("id", id).build()
        return jwtEncoder.encode(JwtEncoderParameters.from(JwsHeader.with(SignatureAlgorithm.RS256).build(), claims)).tokenValue
    }

    private fun call(method: String, path: String, body: String? = null): HttpResponse<String> {
        val publisher = if (body == null) HttpRequest.BodyPublishers.noBody() else HttpRequest.BodyPublishers.ofString(body)
        val request = HttpRequest.newBuilder(URI("http://localhost:$port$path"))
            .header("Authorization", "Bearer ${token()}").header("Content-Type", "application/json")
            .method(method, publisher).build()
        return http.send(request, HttpResponse.BodyHandlers.ofString())
    }

    private fun lines(file: String): List<String> {
        val path = logDir.resolve(file)
        return if (Files.exists(path)) Files.readAllLines(path) else emptyList()
    }

    private val today = LocalDate.now()

    @Test
    fun configuration_writesJsonFilesNamesNoiseLoggersAndSharesTheLogDirectory() {
        // Then
        val backend = lines("open-fls-backend.$today.log").map { mapper.readTree(it) }
        assertThat(backend).isNotEmpty
        assertThat(backend.map { it["event_name"]?.asText() }).contains("application.ready")
        val context = LoggerFactory.getILoggerFactory() as LoggerContext
        assertThat(context.getLogger("org.springframework.web.socket.config.WebSocketMessageBrokerStats").level).isEqualTo(Level.WARN)
        assertThat(context.getLogger("org.springframework.web.servlet.DispatcherServlet").level).isEqualTo(Level.WARN)
    }

    @Test
    fun adminWrite_isAuditedOnceWithTheUserId() {
        // When: erfolgreiche schreibende Anfrage
        val response = call("PATCH", "/api/admin/logs/settings", """{"logger":"ROOT","level":"INFO"}""")

        // Then
        assertThat(response.statusCode()).isEqualTo(200)
        val audit = lines("open-fls-audit.$today.log").map { mapper.readTree(it) }
        val stateChange = audit.last { it["event_name"]?.asText() == "http.state_change" }
        assertThat(stateChange["user_id"].asText()).isEqualTo("7")
        assertThat(stateChange["http.method"].asText()).isEqualTo("PATCH")
        assertThat(stateChange["http.status"].asInt()).isEqualTo(200)
        assertThat(audit.any { it["event_name"]?.asText() == "logging.level.change" && it["user_id"]?.asText() == "7" }).isTrue()
    }

    @Test
    fun adminApi_returnsStructuredEntriesAndDeleteKeepsTodaysFile() {
        // Given: eine Datei von gestern
        val yesterday = logDir.resolve("open-fls-backend.${today.minusDays(1)}.log")
        Files.writeString(yesterday, """{"timestamp":"${today.minusDays(1)}T12:00:00.000Z","level":"INFO","logger":"de.vinz.openfls.X","thread":"t","message":"old"}""" + "\n")

        // When
        val page = mapper.readTree(call("GET", "/api/admin/logs/page?all=true&size=500").body())
        val delete = mapper.readTree(call("DELETE", "/api/admin/logs").body())

        // Then
        val events = page["content"].map { it["eventName"]?.asText() }
        assertThat(events).contains("application.ready")
        assertThat(page["limited"].asBoolean()).isFalse()
        assertThat(delete["deletedFiles"].asInt()).isGreaterThanOrEqualTo(1)
        assertThat(delete["todayKept"].asBoolean()).isTrue()
        assertThat(Files.exists(yesterday)).isFalse()
        assertThat(Files.exists(logDir.resolve("open-fls-backend.$today.log"))).isTrue()
    }

    @Test
    fun liveLog_reachesAStompSubscriberOnlyAfterSubscribing() {
        // Given
        val client = WebSocketStompClient(StandardWebSocketClient())
        client.messageConverter = MappingJackson2MessageConverter()
        val connectHeaders = StompHeaders().also { it.set("Authorization", "Bearer ${token()}") }
        val session: StompSession = client.connectAsync(
            "ws://localhost:$port/api/ws", WebSocketHttpHeaders(), connectHeaders, object : StompSessionHandlerAdapter() {},
        ).get(10, TimeUnit.SECONDS)
        val received = LinkedBlockingQueue<Map<*, *>>()
        session.subscribe("/topic/admin/logs", object : StompFrameHandler {
            override fun getPayloadType(headers: StompHeaders): Type = Map::class.java
            override fun handleFrame(headers: StompHeaders, payload: Any?) {
                (payload as? Map<*, *>)?.let(received::add)
            }
        })
        val probe = LoggerFactory.getLogger("de.vinz.openfls.IntegrationProbe")

        try {
            // When: das Abonnement wird asynchron registriert, daher mehrfach senden
            var entry: Map<*, *>? = null
            val deadline = System.currentTimeMillis() + 10_000
            while (entry == null && System.currentTimeMillis() < deadline) {
                probe.info("live probe")
                entry = received.poll(300, TimeUnit.MILLISECONDS)?.takeIf { it["message"] == "live probe" }
            }

            // Then
            assertThat(entry).`as`("Live-Eintrag").isNotNull
            assertThat(entry!!["logger"]).isEqualTo("de.vinz.openfls.IntegrationProbe")
            assertThat(entry["level"]).isEqualTo("INFO")
        } finally {
            session.disconnect()
            client.stop()
        }
    }

    companion object {
        private val logDir: Path = Path.of("build/logging-it")

        init {
            // Vor dem Kontextstart: leeres Verzeichnis und Zugangsdatei-Attrappen fuer die (ersetzte) MySQL-DataSource.
            logDir.toFile().deleteRecursively()
            Files.createDirectories(logDir)
            val tmp = Path.of(System.getProperty("java.io.tmpdir"))
            Files.writeString(tmp.resolve("openfls-it-db-user"), "sa")
            Files.writeString(tmp.resolve("openfls-it-db-password"), "")
        }

        @JvmStatic
        @AfterAll
        fun cleanUp() {
            logDir.toFile().deleteRecursively()
        }
    }
}
