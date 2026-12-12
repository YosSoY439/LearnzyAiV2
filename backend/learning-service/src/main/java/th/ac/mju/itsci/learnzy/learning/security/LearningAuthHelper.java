package th.ac.mju.itsci.learnzy.learning.security;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.common.TrustedActor;
import th.ac.mju.itsci.learnzy.common.TrustedAuthResolver;
import th.ac.mju.itsci.learnzy.learning.exception.ApiException;

@Component
public class LearningAuthHelper {

    private final String authSecret;
    private final String gatewaySecret;

    public LearningAuthHelper(
            @Value("${learnzy.auth.secret}") String authSecret,
            @Value("${learnzy.gateway.secret}") String gatewaySecret
    ) {
        this.authSecret = authSecret;
        this.gatewaySecret = gatewaySecret;
    }

    public TrustedActor requireSchoolActor(HttpServletRequest request, Role... allowedRoles) {
        TrustedActor actor = TrustedAuthResolver.resolve(request, authSecret, gatewaySecret)
                .orElseThrow(() -> ApiException.unauthorized("UNAUTHORIZED", "Authentication required"));
        if (allowedRoles != null && allowedRoles.length > 0 && !actor.hasRole(allowedRoles)) {
            throw ApiException.forbidden("FORBIDDEN", "Insufficient permissions for this resource");
        }
        if (actor.schoolId() == null) {
            throw ApiException.forbidden("SCHOOL_SCOPE_REQUIRED", "School-scoped account is required");
        }
        return actor;
    }

    public void requireInternalGateway(HttpServletRequest request) {
        if (!TrustedAuthResolver.hasValidGatewaySecret(request, gatewaySecret)) {
            throw ApiException.forbidden("FORBIDDEN", "Invalid or missing internal gateway secret");
        }
    }

    public String getGatewaySecret() {
        return gatewaySecret;
    }
}
