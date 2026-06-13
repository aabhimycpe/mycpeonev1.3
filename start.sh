#!/bin/bash
set -e

export PORT=5000
export API_PORT=3000
export BASE_PATH=/
export NODE_ENV=development

echo "Installing dependencies (offline)..."
pnpm install --prefer-offline 2>&1 | grep -v "Progress:" || true

echo "Building API server..."
pnpm --filter @workspace/api-server run build

echo "Starting API server on port $API_PORT..."
PORT=$API_PORT pnpm --filter @workspace/api-server run start &
API_PID=$!

echo "Starting frontend on port $PORT..."
PORT=$PORT pnpm --filter @workspace/mycpe-one run dev &
FRONTEND_PID=$!

wait $API_PID $FRONTEND_PID
