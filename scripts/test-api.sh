#!/bin/bash
# Integration test script for Serverless Task API
# Usage: ./scripts/test-api.sh <api-url>
# Example: ./scripts/test-api.sh https://abc123.execute-api.us-east-1.amazonaws.com

set -euo pipefail

API_URL="${1:?Usage: $0 <api-url>}"
API_URL="${API_URL%/}" # Remove trailing slash

PASSED=0
FAILED=0
TASK_ID=""

pass() {
  echo "  PASS: $1"
  PASSED=$((PASSED + 1))
}

fail() {
  echo "  FAIL: $1 — $2"
  FAILED=$((FAILED + 1))
}

echo "=== Serverless Task API Integration Tests ==="
echo "API: ${API_URL}"
echo ""

# Test 1: Create a task
echo "[1/7] Create a task"
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "${API_URL}/tasks" \
  -H "Content-Type: application/json" \
  -d '{"title":"Integration test task","description":"Created by test script"}')
HTTP_CODE=$(echo "$RESPONSE" | tail -1)
BODY=$(echo "$RESPONSE" | head -n -1)

if [ "$HTTP_CODE" = "201" ]; then
  TASK_ID=$(echo "$BODY" | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])" 2>/dev/null)
  if [ -n "$TASK_ID" ]; then
    pass "Created task ${TASK_ID}"
  else
    fail "Create task" "Could not parse task ID from response"
  fi
else
  fail "Create task" "Expected 201, got ${HTTP_CODE}"
fi

# Test 2: Get the task by ID
echo "[2/7] Get task by ID"
RESPONSE=$(curl -s -w "\n%{http_code}" "${API_URL}/tasks/${TASK_ID}")
HTTP_CODE=$(echo "$RESPONSE" | tail -1)
BODY=$(echo "$RESPONSE" | head -n -1)

if [ "$HTTP_CODE" = "200" ]; then
  TITLE=$(echo "$BODY" | python3 -c "import sys,json; print(json.load(sys.stdin)['title'])" 2>/dev/null)
  if [ "$TITLE" = "Integration test task" ]; then
    pass "Retrieved task with correct title"
  else
    fail "Get task" "Title mismatch: ${TITLE}"
  fi
else
  fail "Get task" "Expected 200, got ${HTTP_CODE}"
fi

# Test 3: List all tasks
echo "[3/7] List all tasks"
RESPONSE=$(curl -s -w "\n%{http_code}" "${API_URL}/tasks")
HTTP_CODE=$(echo "$RESPONSE" | tail -1)

if [ "$HTTP_CODE" = "200" ]; then
  pass "Listed tasks successfully"
else
  fail "List tasks" "Expected 200, got ${HTTP_CODE}"
fi

# Test 4: Update the task
echo "[4/7] Update task"
RESPONSE=$(curl -s -w "\n%{http_code}" -X PUT "${API_URL}/tasks/${TASK_ID}" \
  -H "Content-Type: application/json" \
  -d '{"title":"Updated task","status":"completed"}')
HTTP_CODE=$(echo "$RESPONSE" | tail -1)
BODY=$(echo "$RESPONSE" | head -n -1)

if [ "$HTTP_CODE" = "200" ]; then
  STATUS=$(echo "$BODY" | python3 -c "import sys,json; print(json.load(sys.stdin)['status'])" 2>/dev/null)
  if [ "$STATUS" = "completed" ]; then
    pass "Updated task status to completed"
  else
    fail "Update task" "Status mismatch: ${STATUS}"
  fi
else
  fail "Update task" "Expected 200, got ${HTTP_CODE}"
fi

# Test 5: Delete the task
echo "[5/7] Delete task"
RESPONSE=$(curl -s -w "\n%{http_code}" -X DELETE "${API_URL}/tasks/${TASK_ID}")
HTTP_CODE=$(echo "$RESPONSE" | tail -1)

if [ "$HTTP_CODE" = "200" ]; then
  pass "Deleted task successfully"
else
  fail "Delete task" "Expected 200, got ${HTTP_CODE}"
fi

# Test 6: Verify task is gone (404)
echo "[6/7] Verify deleted task returns 404"
RESPONSE=$(curl -s -w "\n%{http_code}" "${API_URL}/tasks/${TASK_ID}")
HTTP_CODE=$(echo "$RESPONSE" | tail -1)

if [ "$HTTP_CODE" = "404" ]; then
  pass "Deleted task returns 404"
else
  fail "Verify deletion" "Expected 404, got ${HTTP_CODE}"
fi

# Test 7: Validation — missing title returns 400
echo "[7/7] Validation: missing title returns 400"
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "${API_URL}/tasks" \
  -H "Content-Type: application/json" \
  -d '{"description":"No title provided"}')
HTTP_CODE=$(echo "$RESPONSE" | tail -1)

if [ "$HTTP_CODE" = "400" ]; then
  pass "Missing title returns 400"
else
  fail "Validation" "Expected 400, got ${HTTP_CODE}"
fi

# Summary
echo ""
echo "=== Results ==="
echo "Passed: ${PASSED}/7"
echo "Failed: ${FAILED}/7"

if [ "$FAILED" -gt 0 ]; then
  exit 1
fi

echo "All tests passed!"
