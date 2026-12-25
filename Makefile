SHELL := /bin/bash
RUN_DIR := .run
LOG_DIR := logs
PID_FILE := $(RUN_DIR)/dev.pid
BACKEND_PORT ?= 8000
FRONTEND_PORT ?= 5173

.PHONY: dev dev-daemon daemon stop restart status logs

# Foreground: Ctrl+C stops everything.
# Background: `make dev DAEMON=1` or `make dev-daemon`
dev:
ifeq ($(DAEMON),1)
	@$(MAKE) --no-print-directory dev-daemon
else
	./start.sh
endif

dev-daemon daemon:
	@mkdir -p $(RUN_DIR) $(LOG_DIR)
	@if [ -f $(PID_FILE) ] && kill -0 $$(cat $(PID_FILE)) 2>/dev/null; then \
		echo "Already running (PID $$(cat $(PID_FILE)))"; \
		echo "  Frontend: http://localhost:$(FRONTEND_PORT)"; \
		echo "  Backend:  http://localhost:$(BACKEND_PORT)"; \
	else \
		nohup ./start.sh > $(LOG_DIR)/dev.log 2>&1 & \
		echo $$! > $(PID_FILE); \
		sleep 4; \
		if kill -0 $$(cat $(PID_FILE)) 2>/dev/null; then \
			echo "Started in background (PID $$(cat $(PID_FILE)))"; \
			echo "  Frontend: http://localhost:$(FRONTEND_PORT)"; \
			echo "  Backend:  http://localhost:$(BACKEND_PORT)"; \
			echo "  Logs:     $(LOG_DIR)/dev.log  (make logs)"; \
			echo "  Stop:     make stop"; \
		else \
			echo "Failed to start. Check $(LOG_DIR)/dev.log:"; \
			tail -20 $(LOG_DIR)/dev.log 2>/dev/null; \
			rm -f $(PID_FILE); \
			exit 1; \
		fi; \
	fi

stop:
	@if [ -f $(PID_FILE) ]; then \
		PID=$$(cat $(PID_FILE)); \
		kill $$PID 2>/dev/null || true; \
		for i in 1 2 3 4 5 6; do kill -0 $$PID 2>/dev/null || break; sleep 0.5; done; \
		kill -9 $$PID 2>/dev/null || true; \
		rm -f $(PID_FILE); \
		echo "Stopped dev process (PID $$PID)"; \
	else \
		echo "No running dev process recorded"; \
	fi
	@for port in $(BACKEND_PORT) $(FRONTEND_PORT); do \
		PIDS=$$(lsof -ti:$$port 2>/dev/null || true); \
		if [ -n "$$PIDS" ]; then echo $$PIDS | xargs kill -9 2>/dev/null || true; echo "Freed port $$port"; fi; \
	done

restart: stop dev-daemon

status:
	@if [ -f $(PID_FILE) ] && kill -0 $$(cat $(PID_FILE)) 2>/dev/null; then \
		echo "Running (PID $$(cat $(PID_FILE)))"; \
	else \
		echo "Not running (via make)"; \
	fi
	@for port in $(BACKEND_PORT) $(FRONTEND_PORT); do \
		if lsof -ti:$$port >/dev/null 2>&1; then echo "  port $$port: listening"; else echo "  port $$port: free"; fi; \
	done

logs:
	@tail -f $(LOG_DIR)/dev.log
