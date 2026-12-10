package com.cst438.doodledungeon.api;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import java.util.List;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfiguration {
    @Bean
    OpenAPI openApi() {
        // Swagger's Authorize button sends the app JWT to protected API routes.
        return new OpenAPI()
                .info(new Info().title("DoodleDungeon API").version("1.0.0"))
                .components(new Components().addSecuritySchemes("bearerAuth",
                        new SecurityScheme().type(SecurityScheme.Type.HTTP).scheme("bearer").bearerFormat("JWT")))
                .addSecurityItem(new SecurityRequirement().addList("bearerAuth"));
    }

    @Bean
    OpenApiCustomizer publicSignInRoutes() {
        // An empty operation-level list overrides the global JWT requirement.
        return openApi -> {
            for (String path : List.of("/api/auth/github", "/api/auth/google")) {
                var operation = openApi.getPaths().get(path);
                if (operation != null && operation.getPost() != null) {
                    operation.getPost().setSecurity(List.of());
                }
            }
        };
    }
}
