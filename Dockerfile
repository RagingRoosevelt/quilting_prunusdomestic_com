# Build tooling: Node only. Source is bind-mounted at /app by the Makefile.
# Debian (glibc), not Alpine: Node on musl's small thread stacks segfaulted intermittently (dev, lint).
FROM node:24.21.0-bookworm-slim AS build
WORKDIR /app

# Rust core (rrq-core/) → WebAssembly in src/wasm/. Pinned so the .wasm bytes are reproducible;
# wasm-bindgen-cli must match the wasm-bindgen crate version in rrq-core/Cargo.toml.
FROM rust:1.100.1-slim-bookworm AS rust
RUN rustup target add wasm32-unknown-unknown \
 && cargo install wasm-bindgen-cli --version 0.2.130 --locked \
 && rm -rf /usr/local/cargo/registry
WORKDIR /app

# Desktop prototypes (src-tauri/ Tauri shell, native-demo/ egui): Linux build libraries.
FROM rust AS desktop
RUN apt-get update && apt-get install -y --no-install-recommends \
      pkg-config libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev libxdo-dev \
 && rm -rf /var/lib/apt/lists/*

# Static host for the built site in docs/ (self-hosting or local preview).
FROM nginx:1.30.5-alpine3.24 AS serve
ENV RRQ_BASE=/RRQuilts/
COPY docker/default.conf.template /etc/nginx/templates/default.conf.template
COPY docs/ /usr/share/nginx/html/
