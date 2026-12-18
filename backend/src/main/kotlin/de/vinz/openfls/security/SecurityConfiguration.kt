package de.vinz.openfls.security

import com.nimbusds.jose.jwk.JWK
import com.nimbusds.jose.jwk.JWKSet
import com.nimbusds.jose.jwk.RSAKey
import com.nimbusds.jose.jwk.source.ImmutableJWKSet
import com.nimbusds.jose.jwk.source.JWKSource
import com.nimbusds.jose.proc.SecurityContext
import de.vinz.openfls.logging.StructuredLog
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.http.HttpMethod
import org.springframework.security.authentication.AuthenticationManager
import org.springframework.security.config.Customizer
import org.springframework.security.config.annotation.authentication.builders.AuthenticationManagerBuilder
import org.springframework.security.config.annotation.web.builders.HttpSecurity
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity
import org.springframework.security.config.http.SessionCreationPolicy
import org.springframework.security.core.userdetails.UserDetailsService
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder
import org.springframework.security.crypto.password.PasswordEncoder
import org.springframework.security.oauth2.jwt.JwtDecoder
import org.springframework.security.oauth2.jwt.JwtEncoder
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter
import org.springframework.security.oauth2.server.resource.web.BearerTokenAuthenticationEntryPoint
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter
import de.vinz.openfls.logging.UserContextLoggingFilter
import org.springframework.security.oauth2.server.resource.web.access.BearerTokenAccessDeniedHandler
import org.springframework.security.web.SecurityFilterChain
import org.springframework.web.cors.CorsConfiguration
import org.springframework.web.cors.CorsConfigurationSource
import org.springframework.web.cors.UrlBasedCorsConfigurationSource
import java.security.interfaces.RSAPrivateKey
import java.security.interfaces.RSAPublicKey

@Configuration
@EnableWebSecurity
class SecurityConfiguration {

    private val logger = LoggerFactory.getLogger(SecurityConfiguration::class.java)

    @Value("\${jwt.private-key}")
    private val rsaPrivateKey: RSAPrivateKey? = null

    @Value("\${jwt.public-key}")
    private val rsaPublicKey: RSAPublicKey? = null

    @Value("\${openfls.cors.allowed-origin-patterns:}")
    private val corsAllowedOriginPatterns: List<String> = listOf()

    @Value("\${openfls.cors.enabled:true}")
    private val corsEnabled: Boolean = true

    @Bean
    fun passwordEncoder(): PasswordEncoder = BCryptPasswordEncoder()

    /**
     * The WebSocket handshake must use exactly the same origin allow-list as
     * the HTTP CORS configuration. Exposing the immutable value as a bean keeps
     * both security boundaries in sync without duplicating configuration.
     */
    @Bean
    fun allowedOriginPatterns(): List<String> = corsAllowedOriginPatterns.toList()

    @Bean
    @Throws(Exception::class)
    fun authenticationManager(
        http: HttpSecurity,
        userDetailsService: UserDetailsService,
        passwordEncoder: PasswordEncoder
    ): AuthenticationManager {
        val builder = http.getSharedObject(AuthenticationManagerBuilder::class.java)
        builder.userDetailsService(userDetailsService).passwordEncoder(passwordEncoder)
        return builder.build()
    }

    @Bean
    fun filterChain(http: HttpSecurity): SecurityFilterChain {
        if (corsEnabled) {
            http.cors { }
        } else {
            http.cors { cors -> cors.disable() }
        }
        http.csrf { csrf -> csrf.disable() }

        http.sessionManagement { mgm -> mgm.sessionCreationPolicy(SessionCreationPolicy.STATELESS) }

        http.authorizeHttpRequests { auth ->
            run {
                auth.requestMatchers(HttpMethod.POST, "/api/login/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/changelog/**").permitAll()
                        .requestMatchers("/api/admin/logs/**").hasAuthority("ADMIN")
                        .requestMatchers("/api/admin/backup/**").hasAuthority("ADMIN")
                        .requestMatchers("/api/ws", "/api/ws/**").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/employees/assistance_plan/**").authenticated()
                        .requestMatchers(HttpMethod.PUT, "/api/employees/assistance_plan/**").authenticated()
                        .requestMatchers(HttpMethod.DELETE, "/api/employees/assistance_plan/**").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/employees/**").hasAuthority("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/employees/**").hasAnyAuthority("ADMIN", "LEAD")
                        .requestMatchers(HttpMethod.DELETE, "/api/employees/**").hasAuthority("ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/permissions/**").hasAuthority("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/permissions/**").hasAuthority("ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/permissions/**").hasAuthority("ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/categories/**").hasAuthority("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/categories/**").hasAuthority("ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/categories/**").hasAuthority("ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/hour_types/**").hasAuthority("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/hour_types/**").hasAuthority("ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/hour_types/**").hasAuthority("ADMIN")
                        // Einstellungen der Zuteilungen ändert auch die Leitung; der Controller prüft die Leitung des Bereichs.
                        .requestMatchers(HttpMethod.PUT, "/api/institutions/*/allocation_settings").hasAnyAuthority("ADMIN", "LEAD")
                        .requestMatchers(HttpMethod.POST, "/api/institutions/**").hasAuthority("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/institutions/**").hasAuthority("ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/institutions/**").hasAuthority("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/contingents/evaluations/employee/**").authenticated()
                        // Eigene Kontingente und eigene Auslastung („Meine Auslastung“): die Controller erlauben nur sich selbst, Admin und die Leitung der Person.
                        .requestMatchers(HttpMethod.GET, "/api/contingents/employee/*").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/contingents/evaluations/institution/*/employee/*/*").authenticated()
                        .requestMatchers("/api/absences/**").authenticated()
                        .requestMatchers("/api/contingents/**").hasAnyAuthority("ADMIN", "LEAD")
                        .requestMatchers(HttpMethod.POST, "/api/sponsors/**").hasAnyAuthority("ADMIN", "LEAD")
                        .requestMatchers(HttpMethod.PUT, "/api/sponsors/**").hasAnyAuthority("ADMIN", "LEAD")
                        .requestMatchers(HttpMethod.DELETE, "/api/sponsors/**").hasAnyAuthority("ADMIN", "LEAD")
                        .requestMatchers("/api/client_dashboards/**").authenticated()
                        .requestMatchers("/api/institution_dashboards/**").authenticated()
                        .requestMatchers("/api/client_tasks/**").authenticated()
                        .requestMatchers("/api/**").authenticated()
                        // Alles ausserhalb von /api sind die oeffentlichen Frontend-Assets (SPA).
                        .anyRequest().permitAll()
            }
        }

        http.oauth2ResourceServer { oauth2 -> oauth2
                .jwt(Customizer.withDefaults())
                .authenticationEntryPoint { request, response, exception ->
                    StructuredLog.audit("authentication.token.rejected", "denied", "http.path", request.requestURI)
                    BearerTokenAuthenticationEntryPoint().commence(request, response, exception)
                }
                .accessDeniedHandler { request, response, exception ->
                    StructuredLog.audit("authorization.denied", "denied", "http.path", request.requestURI)
                    BearerTokenAccessDeniedHandler().handle(request, response, exception)
                }
        }

        // user_id fuer Request- und Audit-Logs, sobald das Token geprueft ist.
        http.addFilterAfter(UserContextLoggingFilter(), BearerTokenAuthenticationFilter::class.java)

        return http.build()
    }

    @Bean
    fun jwtEncoder(): JwtEncoder? {
        val jwk: JWK = RSAKey.Builder(rsaPublicKey).privateKey(rsaPrivateKey).build()
        val jwkSource: JWKSource<SecurityContext> = ImmutableJWKSet(JWKSet(jwk))
        return NimbusJwtEncoder(jwkSource)
    }

    @Bean
    fun jwtDecoder(): JwtDecoder? = NimbusJwtDecoder.withPublicKey(rsaPublicKey).build()

    @Bean
    fun jwtAuthenticationConverter(): JwtAuthenticationConverter? {
        val jwtGrantedAuthoritiesConverter = JwtGrantedAuthoritiesConverter().apply {
            setAuthoritiesClaimName("roles")
            setAuthorityPrefix("")
        }

        return JwtAuthenticationConverter().apply {
            setJwtGrantedAuthoritiesConverter(jwtGrantedAuthoritiesConverter)
        }
    }

    @Bean
    fun corsConfigurationSource(): CorsConfigurationSource {
        logger.info("event_name=security.cors.configured outcome=success allowed_origin_pattern_count={}", corsAllowedOriginPatterns.size)
        val config = CorsConfiguration().apply {
            allowCredentials = true
            allowedOriginPatterns = corsAllowedOriginPatterns
            addAllowedHeader("*")
            addAllowedMethod("OPTIONS")
            addAllowedMethod("HEAD")
            addAllowedMethod("GET")
            addAllowedMethod("PUT")
            addAllowedMethod("POST")
            addAllowedMethod("DELETE")
            addAllowedMethod("PATCH")
        }

        val source = UrlBasedCorsConfigurationSource().apply {
            registerCorsConfiguration("/**", config)
        }

        return source
    }
}
