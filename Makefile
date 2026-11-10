# Local commands for MetroIsJustABus. Requires Docker. Run `make` to see the list.
# These are conveniences for developers; CI does not use this file.

CORE_IMAGE := metro-core:local
WEB_IMAGE  := metro-web:local
CORE_PORT  ?= 8080
WEB_PORT   ?= 3000

.DEFAULT_GOAL := help
.PHONY: help verify build build-core build-web up down restart status logs health open clean

help: ## Show this list
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "}; {printf "  make %-10s %s\n", $$1, $$2}'

verify: ## Run all local checks (mvnw verify, both image builds, /health)
	@bash scripts/verify-local.sh

build: build-core build-web ## Build both images

build-core: ## Build the core image
	docker build -t $(CORE_IMAGE) Backend/services/core

build-web: ## Build the web image
	docker build -t $(WEB_IMAGE) Frontend/apps/web

up: build down ## Build and start core and web in the background
	docker run -d --rm --name metro-core -p $(CORE_PORT):8080 $(CORE_IMAGE)
	docker run -d --rm --name metro-web -p $(WEB_PORT):3000 $(WEB_IMAGE)
	@echo "web:  http://localhost:$(WEB_PORT)"
	@echo "core: http://localhost:$(CORE_PORT)/health"

down: ## Stop core and web
	-@docker stop metro-core metro-web >/dev/null 2>&1 || true

restart: down up ## Stop, rebuild and start again

status: ## Show the running containers
	@docker ps --filter name=metro- --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'

logs: ## Follow the logs of both containers (Ctrl+C to stop)
	@docker logs -f metro-core & docker logs -f metro-web; wait

health: ## Check that core and web answer
	@curl -fsS http://localhost:$(CORE_PORT)/health && echo
	@curl -fsS -o /dev/null -w "web: HTTP %{http_code}\n" http://localhost:$(WEB_PORT)/

open: ## Open the web app in the browser (macOS)
	@open http://localhost:$(WEB_PORT)

clean: down ## Stop containers and remove the local images and build output
	-docker rmi $(CORE_IMAGE) $(WEB_IMAGE) 2>/dev/null
	rm -rf Backend/services/core/target Frontend/apps/web/.next
