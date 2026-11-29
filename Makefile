# Local commands for MetroIsJustABus. Requires Docker. Run `make` to see the list.
# These are conveniences for developers; CI does not use this file.
#
# `make up` runs the same stack as the VMs (PostgreSQL, core, web; infra/dev/compose.yaml),
# built from your working tree (infra/local/compose.override.yaml). On the first run it creates,
# in .local/ (git-ignored): a database password, an RSA key for core's tokens and one staff
# account. They are only for your machine; never copy the development or production secrets here.

LOCAL_DIR := .local
DB_PASS   := $(LOCAL_DIR)/db-password
JWT_KEY   := $(LOCAL_DIR)/jwt-dev.pem
STAFF     := $(LOCAL_DIR)/staff-seed
LOCAL_FILES := $(DB_PASS) $(JWT_KEY) $(STAFF)

CORE_PORT ?= 8080
WEB_PORT  ?= 3000

export IMAGE_TAG      := local
export LOCAL_PLATFORM := $(if $(filter arm64 aarch64,$(shell uname -m)),linux/arm64,linux/amd64)

# Every compose command needs the variables, because the compose file refuses to load without them.
COMPOSE := DEV_DB_PASSWORD="$$(cat $(DB_PASS))" \
	CORE_JWT_PRIVATE_KEY="$$(cat $(JWT_KEY))" \
	STAFF_SEED_ACCOUNTS="$$(cat $(STAFF))" \
	docker compose -p metro-local -f infra/dev/compose.yaml -f infra/local/compose.override.yaml

.DEFAULT_GOAL := help
.PHONY: help verify build up down reset restart status logs health psql staff open clean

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

$(STAFF): | $(LOCAL_DIR)
	@printf 'staff@metro.local:Local Staff:%s' "$$(openssl rand -hex 12)" > $@ && chmod 600 $@
	@echo "created $@ (local staff account; see: make staff)"

build: $(LOCAL_FILES) ## Build the core and web images from the working tree
	@$(COMPOSE) build

up: $(LOCAL_FILES) ## Build and start db, core and web; waits until they are healthy
	@$(COMPOSE) up -d --build --wait --wait-timeout 180
	@echo "web:  http://localhost:$(WEB_PORT)"
	@echo "core: http://localhost:$(CORE_PORT)/health"
	@echo "staff sign-in: make staff"

down: $(LOCAL_FILES) ## Stop the stack (the database is kept)
	@$(COMPOSE) down

reset: $(LOCAL_FILES) ## Stop the stack and delete the local database
	@$(COMPOSE) down -v

restart: down up ## Stop, rebuild and start again

status: $(LOCAL_FILES) ## Show the containers of the stack
	@$(COMPOSE) ps

logs: $(LOCAL_FILES) ## Follow the logs (Ctrl+C to stop)
	@$(COMPOSE) logs -f

health: ## Check that core and web answer
	@curl -fsS http://localhost:$(CORE_PORT)/health && echo
	@curl -fsS -o /dev/null -w "web: HTTP %{http_code}\n" http://localhost:$(WEB_PORT)/

psql: $(LOCAL_FILES) ## Open psql on the local database (\q to leave)
	@$(COMPOSE) exec db psql -U metro -d metro

staff: $(STAFF) ## Show the local staff sign-in (email and password)
	@awk -F: '{print "email:    " $$1 "\npassword: " $$3}' $(STAFF)

open: ## Open the web app in the browser (macOS)
	@open http://localhost:$(WEB_PORT)

clean: reset ## Delete the stack, its database, the local images and build output (keeps .local/)
	-docker rmi metro-core:local metro-web:local 2>/dev/null
	rm -rf Backend/services/core/target Frontend/apps/web/.next
