# Prunus Quilts developer commands. Host needs only Docker, make, and git.
# Container targets run in the `build` image as the host user with the repo mounted at /app.

.DEFAULT_GOAL := help
SHELL := /bin/bash

IMAGE      := rrquilts-build
SERVE_IMG  := rrquilts-serve
RRQ_BASE  ?= /
# Pages custom domain written to docs/CNAME (empty: none). Moving build (spec 053): see `moving`.
RRQ_DOMAIN ?= quilting.prunusdomestic.com
RRQ_MOVING ?=
RRQ_DIST   ?= docs
RRQ_MOVE_TO ?=
RRQ_MOVE_FROM ?=
PORT      ?= 9000
SERVE_PORT ?= 8080
# First host address, for opening the servers from other computers on the network (Linux).
LAN_IP    := $(shell hostname -I 2>/dev/null | cut -d' ' -f1)
# npm cache lives outside the repo so dev-server file watching never sees it.
NPM_CACHE ?= $(HOME)/.cache/rrquilts-npm
POLL      ?=

# Pre-steps run before the git action; append targets to extend.
COMMIT_PRE ?= check
export MSG
PUSH_PRE   ?= ensure-clean build ensure-docs-clean

TTY := $(shell [ -t 0 ] && echo -it)
# Quoted: the checkout path may contain spaces.
RUN = docker run --rm $(TTY) -u $$(id -u):$$(id -g) \
	-e HOME=/tmp -e npm_config_cache=/npm-cache -v "$(NPM_CACHE)":/npm-cache \
	-e RRQ_BASE="$(RRQ_BASE)" -e RRQ_POLL="$(POLL)" -e RRQ_DOMAIN="$(RRQ_DOMAIN)" \
	-e RRQ_MOVING="$(RRQ_MOVING)" -e RRQ_DIST="$(RRQ_DIST)" \
	-e RRQ_MOVE_TO="$(RRQ_MOVE_TO)" -e RRQ_MOVE_FROM="$(RRQ_MOVE_FROM)" \
	-v "$(CURDIR)":/app -w /app $(1) $(IMAGE)

.PHONY: help image install dev build moving test lint format check serve clean commit push release ensure-clean ensure-docs-clean

help: ## List targets
	@grep -hE '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

image:
	@mkdir -p "$(NPM_CACHE)"
	@docker build -q --target build -t $(IMAGE) . >/dev/null

# Dockerfile: a new base image needs its own native packages (esbuild, rollup), so reinstall.
node_modules/.package-lock.json: package-lock.json src-pwa/package-lock.json Dockerfile | image
	$(RUN) sh -c 'npm ci && npm ci --prefix src-pwa'

install: image ## Install dependencies (npm ci)
	$(RUN) sh -c 'npm ci && npm ci --prefix src-pwa'

dev: node_modules/.package-lock.json ## Dev server on :9000 with live reload (POLL=1 for polling)
	@echo "Dev server: http://localhost:$(PORT)$(RRQ_BASE)$(if $(LAN_IP), · http://$(LAN_IP):$(PORT)$(RRQ_BASE))"
	$(call RUN,-p $(PORT):9000) npx quasar dev -m pwa --hostname 0.0.0.0 --port 9000

build: node_modules/.package-lock.json ## Production build into docs/
	$(RUN) npx quasar build -m pwa
	@# The Tests tab (src/dev, DevPage) is dev-server only: none of it may reach the site.
	@! grep -rlq -e 'Tell Claude the reference' -e 'Hexagon blocks, each different' docs \
		|| { echo "docs/ contains dev-only Tests code (import.meta.env.DEV guard missing?)"; exit 1; }

moving: node_modules/.package-lock.json ## The old address's moving build (spec 053) into dist/moving
	$(MAKE) --no-print-directory build RRQ_MOVING=1 RRQ_BASE=/RRQuilts/ RRQ_DOMAIN= RRQ_DIST=dist/moving-next
	@# Refilled, not replaced: a server already serving dist/moving keeps seeing it.
	@mkdir -p dist/moving && find dist/moving -mindepth 1 -delete && cp -a dist/moving-next/. dist/moving/ && rm -r dist/moving-next

test: node_modules/.package-lock.json ## Run unit tests
	$(RUN) npm run test:unit:ci

lint: node_modules/.package-lock.json ## Lint and format check
	$(RUN) npm run lint
	$(RUN) npm run format:check

format: node_modules/.package-lock.json ## Auto-format files with Prettier
	$(RUN) npm run format

check: lint test build ## lint -> test -> build (stops at first failure)

serve: ## Serve docs/ with nginx on :8080 under RRQ_BASE
	docker build -q --target serve -t $(SERVE_IMG) . >/dev/null
	@echo "Serving http://localhost:$(SERVE_PORT)$(RRQ_BASE)$(if $(LAN_IP), · http://$(LAN_IP):$(SERVE_PORT)$(RRQ_BASE))"
	docker run --rm $(TTY) -p $(SERVE_PORT):80 -e RRQ_BASE="$(RRQ_BASE)" $(SERVE_IMG)

clean: image ## Remove node_modules, caches, and docs/
	$(RUN) rm -rf node_modules .quasar .cache dist docs

commit: $(COMMIT_PRE) ## Run checks, then commit everything incl. docs/ (MSG="...")
	git add -A
	@# Read MSG from the environment so multi-line messages survive make expansion.
	@if [ -n "$$MSG" ]; then git commit -m "$$MSG"; else git commit; fi

release: ## Claude writes the changelog entry, sets the version, commits, pushes, tags
	@scripts/release.sh

push: $(PUSH_PRE) ## Refuse if dirty or docs/ stale, then push current branch
	git push -u origin HEAD

ensure-clean:
	@git diff --quiet && git diff --cached --quiet && [ -z "$$(git ls-files --others --exclude-standard)" ] \
		|| { echo "Working tree is dirty; commit first (make commit)."; exit 1; }

ensure-docs-clean:
	@[ -z "$$(git status --porcelain -- docs)" ] \
		|| { echo "docs/ is stale vs a fresh build; run make commit."; exit 1; }
