FROM node:24-bookworm-slim AS frontend
WORKDIR /app
COPY frontend/ .
RUN npm ci && npm run build
FROM rust:1.95-bookworm AS backend
WORKDIR /app
COPY backend/ .
RUN cargo test --locked && cargo build --locked --release
FROM debian:bookworm-slim
WORKDIR /app
COPY --from=backend /app/target/release/cerveau /app/cerveau
COPY --from=frontend /app/dist/browser/ /app/public/
USER 65534:65534
EXPOSE 8080
CMD ["/app/cerveau"]
