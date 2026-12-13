# syntax=docker/dockerfile:1

# --- Build Stage ---
FROM eclipse-temurin:21-jdk-alpine AS builder
WORKDIR /workspace

RUN mkdir -p api-gateway identity-school-service learning-service tutor-service
COPY gradlew gradlew.bat settings.gradle build.gradle ./
COPY gradle ./gradle
COPY common-core ./common-core
COPY learning-service ./learning-service

RUN sed -i 's/\r$//' gradlew && chmod +x gradlew \
    && ./gradlew :learning-service:bootJar -x test --no-daemon \
    && JAR_FILE=$(find learning-service/build/libs -maxdepth 1 -type f -name '*.jar' ! -name '*-plain.jar' | head -n 1) \
    && test -n "$JAR_FILE" \
    && cp "$JAR_FILE" /workspace/app.jar

# --- Runtime Stage ---
FROM eclipse-temurin:21-jre-alpine AS runtime
WORKDIR /app

RUN addgroup -S learnzy && adduser -S -G learnzy learnzy \
    && mkdir -p /app/data /app/uploads \
    && chown -R learnzy:learnzy /app

COPY --from=builder --chown=learnzy:learnzy /workspace/app.jar /app/app.jar

USER learnzy

# Spring Boot binds ${PORT:${LEARNING_PORT:8082}} so Render's injected PORT works seamlessly
EXPOSE 8082

ENTRYPOINT ["java", "-XX:+UseContainerSupport", "-XX:MaxRAMPercentage=75.0", "-XX:TieredStopAtLevel=1", "-Dspring.jmx.enabled=false", "-jar", "/app/app.jar"]
