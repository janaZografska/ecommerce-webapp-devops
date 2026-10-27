FROM maven:3.9-eclipse-temurin-11 AS build

WORKDIR /build

COPY pom.xml .
COPY src ./src

RUN mvn -B -ntp -DskipTests package


FROM eclipse-temurin:11-jre

WORKDIR /app

COPY --from=build /build/target/product-service-0.0.1-SNAPSHOT.jar app.jar

EXPOSE 8082

USER 10001

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
