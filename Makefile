# Local commands for MetroIsJustABus. Requires Docker. Run `make` to see the list.
# These are conveniences for developers; CI does not use this file.
#
# `make up` runs the same stack as the VMs (PostgreSQL, RabbitMQ, core, ticketing, notification,
# web and the Nginx gateway; infra/dev/compose.yaml), built from your working tree
# (infra/local/compose.override.yaml). On the first run it creates, in .local/ (git-ignored): a
# database password, a RabbitMQ password, an RSA key for core's tokens, one staff account and a
# self-signed HTTPS certificate for the gateway (013). They are only for your machine; never copy the
# development or production secrets here.

LOCAL_DIR := .local
DB_PASS   := $(LOCAL_DIR)/db-password
JWT_KEY   := $(LOCAL_DIR)/jwt-dev.pem
STAFF     := $(LOCAL_DIR)/staff-seed
MQ_PASS   := $(LOCAL_DIR)/rabbitmq-password
TLS_CERT  := $(LOCAL_DIR)/tls/cert.pem
GRAFANA_PASS := $(LOCAL_DIR)/grafana-admin-password
BACKUPS   := $(LOCAL_DIR)/backups
LOCAL_FILES := $(DB_PASS) $(JWT_KEY) $(STAFF) $(MQ_PASS) $(TLS_CERT) $(GRAFANA_PASS) $(BACKUPS)

CORE_PORT ?= 8080
WEB_PORT  ?= 3000
LOCAL_DB_PORT ?= 5433
# The gateway listens on 80 and 443 on the VMs; locally on 8000 and 8443 so it needs no privileged port.
# HTTP redirects to HTTPS (013), so the redirect carries the local HTTPS port.
export GATEWAY_PORT ?= 8000
export GATEWAY_TLS_PORT ?= 8443
export HTTPS_PORT_SUFFIX := :$(GATEWAY_TLS_PORT)
export TLS_DIR := $(CURDIR)/$(LOCAL_DIR)/tls
export LOCAL_DB_PORT
# Monitoring and backups (013): Alloy sends only this project's logs; dumps go to .local/backups as your user.
export METRO_PROJECT := metro-local
export BACKUP_DIR := $(CURDIR)/$(BACKUPS)
export BACKUP_UID := $(shell id -u)
export BACKUP_GID := $(shell id -g)

export IMAGE_TAG      := local
export LOCAL_PLATFORM := $(if $(filter arm64 aarch64,$(shell uname -m)),linux/arm64,linux/amd64)

# Every compose command needs the variables, because the compose file refuses to load without them.
COMPOSE := DEV_DB_PASSWORD="$$(cat $(DB_PASS))" \
	CORE_JWT_PRIVATE_KEY="$$(cat $(JWT_KEY))" \
	STAFF_SEED_ACCOUNTS="$$(cat $(STAFF))" \
	RABBITMQ_PASSWORD="$$(cat $(MQ_PASS))" \
	GRAFANA_ADMIN_PASSWORD="$$(cat $(GRAFANA_PASS))" \
	METRO_JWT_PUBLIC_KEY="$$(openssl pkey -in $(JWT_KEY) -pubout 2>/dev/null)" \
	GATEWAY_CONFIG_HASH="$$(shasum -a 256 infra/dev/gateway/nginx.conf | cut -c1-16)" \
	docker compose -p metro-local -f infra/dev/compose.yaml -f infra/local/compose.override.yaml

.DEFAULT_GOAL := help
.PHONY: help verify build up down reset restart status logs health psql staff grafana backup open clean repair-local

help: ## Show this list
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "}; {printf "  make %-10s %s\n", $$1, $$2}'

verify: ## Run all local checks (mvnw verify, both image builds, full stack /health)
	@bash scripts/verify-local.sh

$(LOCAL_DIR):
	@mkdir -p $@ && chmod 700 $@

$(DB_PASS): | $(LOCAL_DIR)
	@openssl rand -hex 16 > $@ && chmod 600 $@

$(JWT_KEY): | $(LOCAL_DIR)
	@openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out $@ 2>/dev/null && chmod 600 $@
	@echo "created $@ (local token key)"

$(MQ_PASS): | $(LOCAL_DIR)
	@openssl rand -hex 16 > $@ && chmod 600 $@

# Self-signed certificate of the local gateway, for localhost only.
$(TLS_CERT): | $(LOCAL_DIR)
	@mkdir -p $(LOCAL_DIR)/tls && chmod 700 $(LOCAL_DIR)/tls
	@openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 825 -subj "/CN=MetroIsJustABus local" \
		-addext "subjectAltName=DNS:localhost,IP:127.0.0.1" \
		-keyout $(LOCAL_DIR)/tls/key.pem -out $@ 2>/dev/null && chmod 600 $(LOCAL_DIR)/tls/key.pem
	@echo "created $@ (local HTTPS certificate, self-signed)"

$(GRAFANA_PASS): | $(LOCAL_DIR)
	@openssl rand -hex 16 > $@ && chmod 600 $@

$(BACKUPS): | $(LOCAL_DIR)
	@mkdir -p $@ && chmod 700 $@

$(STAFF): | $(LOCAL_DIR)
	@printf 'staff@metro.local:Local Staff:%s' "$$(openssl rand -hex 12)" > $@ && chmod 600 $@
	@echo "created $@ (local staff account; see: make staff)"

build: $(LOCAL_FILES) ## Build the core, ticketing, notification and web images from the working tree
	@$(COMPOSE) build

up: $(LOCAL_FILES) ## Build and start the whole stack; waits until it is healthy
	@$(COMPOSE) up -d --build --wait --wait-timeout 180
	@echo "gateway: https://localhost:$(GATEWAY_TLS_PORT)  (web; /api/ticketing/health, /api/notification/health; self-signed)"
	@echo "web:     http://localhost:$(WEB_PORT)"
	@echo "core:    http://localhost:$(CORE_PORT)/health"
	@echo "grafana: https://localhost:$(GATEWAY_TLS_PORT)/grafana/  (make grafana for the sign-in)"
	@echo "staff sign-in: make staff"

down: $(LOCAL_FILES) ## Stop the stack (the database is kept)
	@$(COMPOSE) down

reset: $(LOCAL_FILES) ## Stop the stack and delete the local database
	@$(COMPOSE) down -v

repair-local: $(LOCAL_FILES) ## Repair local Flyway metadata for a known migration change; then run make up
	@cd Backend/services/core && \
		FLYWAY_URL="jdbc:postgresql://localhost:$(LOCAL_DB_PORT)/metro" \
		FLYWAY_USER=metro \
		FLYWAY_PASSWORD="$$(cat ../../../$(DB_PASS))" \
		FLYWAY_SCHEMAS=core \
		FLYWAY_DEFAULT_SCHEMA=core \
		./mvnw -B -ntp org.flywaydb:flyway-maven-plugin:12.11.0:repair

restart: down up ## Stop, rebuild and start again

status: $(LOCAL_FILES) ## Show the containers of the stack
	@$(COMPOSE) ps

logs: $(LOCAL_FILES) ## Follow the logs (Ctrl+C to stop)
	@$(COMPOSE) logs -f

health: ## Check that core, web, the gateway, ticketing and notification answer
	@curl -fsS http://localhost:$(CORE_PORT)/health && echo
	@curl -fsS -o /dev/null -w "web: HTTP %{http_code}\n" http://localhost:$(WEB_PORT)/
	@curl -fsS -o /dev/null -w "gateway (http -> https): HTTP %{http_code}\n" http://localhost:$(GATEWAY_PORT)/
	@curl -fsSk -o /dev/null -w "gateway (web, https): HTTP %{http_code}\n" https://localhost:$(GATEWAY_TLS_PORT)/
	@printf 'ticketing: ' && curl -fsSk https://localhost:$(GATEWAY_TLS_PORT)/api/ticketing/health && echo
	@printf 'notification: ' && curl -fsSk https://localhost:$(GATEWAY_TLS_PORT)/api/notification/health && echo

psql: $(LOCAL_FILES) ## Open psql on the local database (\q to leave)
	@$(COMPOSE) exec db psql -U metro -d metro

staff: $(STAFF) ## Show the local staff sign-in (email and password)
	@awk -F: '{print "email:    " $$1 "\npassword: " $$3}' $(STAFF)

grafana: $(GRAFANA_PASS) ## Show the local Grafana sign-in (monitoring, 013)
	@echo "url:      https://localhost:$(GATEWAY_TLS_PORT)/grafana/"
	@echo "user:     admin"
	@echo "password: $$(cat $(GRAFANA_PASS))"

backup: $(LOCAL_FILES) ## Dump the local database now into .local/backups (013)
	@$(COMPOSE) run --rm --no-deps -T backup once manual

open: ## Open the web app in the browser (macOS)
	@open http://localhost:$(WEB_PORT)

clean: reset ## Delete the stack, its database, the local images and build output (keeps .local/)
	-docker rmi metro-core:local metro-ticketing:local metro-notification:local metro-web:local 2>/dev/null
	rm -rf Backend/services/core/target Backend/services/ticketing/target Backend/services/notification/target Frontend/apps/web/.next