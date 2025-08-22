#!/usr/bin/env node
// MCP启动包装器 - 处理ES6模块和环境变量
process.env.YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY || '';
import('./index.js').catch(error => {
  console.error('Failed to start MCP server:', error);
  process.exit(1);
});
