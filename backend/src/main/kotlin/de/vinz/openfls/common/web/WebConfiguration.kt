package de.vinz.openfls.common.web

import org.springframework.context.annotation.Configuration
import org.springframework.core.io.Resource
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.method.HandlerTypePredicate
import org.springframework.web.servlet.config.annotation.PathMatchConfigurer
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer
import org.springframework.web.servlet.resource.PathResourceResolver

/**
 * Legt die REST-API unter `/api` und liefert das gebaute Angular-Frontend als
 * Static Resource unter `/` aus (inklusive SPA-Fallback auf `index.html`).
 * Das optionale React-Frontend liegt unter `/v2/` mit eigenem Fallback auf
 * `v2/index.html`.
 */
@Configuration
class WebConfiguration : WebMvcConfigurer {

    override fun configurePathMatch(configurer: PathMatchConfigurer) {
        configurer.addPathPrefix(API_PREFIX, HandlerTypePredicate.forAnnotation(RestController::class.java))
    }

    override fun addResourceHandlers(registry: ResourceHandlerRegistry) {
        registry.addResourceHandler("/**")
            .addResourceLocations("classpath:/static/")
            .resourceChain(true)
            .addResolver(SinglePageAppResourceResolver())
    }

    /**
     * Unbekannte Pfade ausserhalb von `/api` und ohne Dateiendung (Angular-
     * Deep-Links wie `/clients/5`) liefern `index.html`. Fehlende Dateien und
     * unbekannte API-Pfade bleiben ein 404. Pfade unter `v2/` fallen auf
     * `v2/index.html` zurueck (nur, wenn das React-Frontend eingebettet ist).
     */
    internal class SinglePageAppResourceResolver : PathResourceResolver() {
        override fun getResource(resourcePath: String, location: Resource): Resource? {
            super.getResource(resourcePath, location)?.let { return it }
            val isApiPath = resourcePath == "api" || resourcePath.startsWith("api/")
            val hasFileExtension = resourcePath.substringAfterLast('/').contains('.')
            if (isApiPath || hasFileExtension) {
                return null
            }
            val indexPath = if (resourcePath == "v2" || resourcePath.startsWith("v2/")) "v2/index.html" else "index.html"
            return location.createRelative(indexPath).takeIf { it.exists() }
        }
    }

    companion object {
        const val API_PREFIX = "/api"
    }
}
