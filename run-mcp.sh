#!/bin/bash
cd "$(dirname "$0")"
export NODE_OPTIONS="--experimental-modules"
export YOUTUBE_API_KEY="${YOUTUBE_API_KEY:-AIzaSyDur5Zu7eDZbh3I-yXLsTfKhCkew1XjWGQ}"
exec "/opt/homebrew/bin/node" start-mcp.js
