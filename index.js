#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import axios from 'axios';

const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';
let apiKey = process.env.YOUTUBE_API_KEY || '';

// 调试日志函数
function debugLog(message, data = null) {
  console.error(`[YouTube MCP Debug] ${message}`, data ? JSON.stringify(data, null, 2) : '');
}

function extractPlaylistId(input) {
  if (!input) return null;
  
  // 处理完整URL
  if (input.includes('list=')) {
    const match = input.match(/list=([^&]+)/);
    return match ? match[1] : null;
  }
  
  // 处理纯ID
  if (input.match(/^[A-Za-z0-9_-]+$/)) {
    return input;
  }
  
  return null;
}

function extractVideoId(input) {
  if (!input) return null;
  
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]+)/,
    /^([A-Za-z0-9_-]{11})$/
  ];
  
  for (const pattern of patterns) {
    const match = input.match(pattern);
    if (match) return match[1];
  }
  
  return null;
}

const server = new Server(
  {
    name: 'youtube-mcp-server',
    version: '3.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

const TOOLS = [
  {
    name: 'youtube_set_api_key',
    description: 'Set the YouTube Data API key for subsequent requests',
    inputSchema: {
      type: 'object',
      properties: {
        apiKey: {
          type: 'string',
          description: 'YouTube Data API key',
        },
      },
      required: ['apiKey'],
    },
  },
  {
    name: 'youtube_get_playlist_info',
    description: 'Get information about a YouTube playlist',
    inputSchema: {
      type: 'object',
      properties: {
        playlistId: {
          type: 'string',
          description: 'YouTube playlist ID or URL containing the playlist',
        },
        apiKey: {
          type: 'string',
          description: 'Optional: YouTube API key (uses stored key if not provided)',
        },
      },
      required: ['playlistId'],
    },
  },
  {
    name: 'youtube_get_playlist_items',
    description: 'Get all videos from a YouTube playlist',
    inputSchema: {
      type: 'object',
      properties: {
        playlistId: {
          type: 'string',
          description: 'YouTube playlist ID or URL containing the playlist',
        },
        maxResults: {
          type: 'number',
          description: 'Maximum number of results to return (default: all)',
        },
        apiKey: {
          type: 'string',
          description: 'Optional: YouTube API key (uses stored key if not provided)',
        },
      },
      required: ['playlistId'],
    },
  },
  {
    name: 'youtube_get_video_info',
    description: 'Get detailed information about a YouTube video',
    inputSchema: {
      type: 'object',
      properties: {
        videoId: {
          type: 'string',
          description: 'YouTube video ID or URL',
        },
        apiKey: {
          type: 'string',
          description: 'Optional: YouTube API key (uses stored key if not provided)',
        },
      },
      required: ['videoId'],
    },
  },
  {
    name: 'youtube_search',
    description: 'Search YouTube for videos, channels, or playlists',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Search query',
        },
        type: {
          type: 'string',
          description: 'Type of content to search: video, channel, playlist (default: video)',
          enum: ['video', 'channel', 'playlist'],
        },
        maxResults: {
          type: 'number',
          description: 'Maximum number of results (default: 10, max: 50)',
        },
        apiKey: {
          type: 'string',
          description: 'Optional: YouTube API key (uses stored key if not provided)',
        },
      },
      required: ['query'],
    },
  },
];

server.setRequestHandler(ListToolsRequestSchema, async () => {
  debugLog('Listing available tools');
  return { tools: TOOLS };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  
  debugLog(`Tool called: ${name}`, args);
  
  try {
    switch (name) {
      case 'youtube_set_api_key': {
        apiKey = args.apiKey;
        debugLog('API key has been set');
        return {
          content: [{
            type: 'text',
            text: 'API key has been set successfully.',
          }],
        };
      }
      
      case 'youtube_get_playlist_info': {
        const key = args.apiKey || apiKey;
        if (!key) {
          throw new Error('API key is required. Please set it first using youtube_set_api_key or provide it as a parameter.');
        }
        
        const playlistId = extractPlaylistId(args.playlistId);
        if (!playlistId) {
          throw new Error('Invalid playlist ID or URL');
        }
        
        debugLog(`Fetching playlist info for: ${playlistId}`);
        
        const response = await axios.get(`${YOUTUBE_API_BASE}/playlists`, {
          params: {
            part: 'snippet,contentDetails,status',
            id: playlistId,
            key: key,
          },
        });
        
        if (!response.data.items || response.data.items.length === 0) {
          throw new Error('Playlist not found');
        }
        
        const playlist = response.data.items[0];
        const result = {
          id: playlist.id,
          title: playlist.snippet.title,
          description: playlist.snippet.description,
          channelId: playlist.snippet.channelId,
          channelTitle: playlist.snippet.channelTitle,
          publishedAt: playlist.snippet.publishedAt,
          itemCount: playlist.contentDetails.itemCount,
          privacyStatus: playlist.status.privacyStatus,
          thumbnails: playlist.snippet.thumbnails,
        };
        
        debugLog('Playlist info retrieved successfully');
        
        return {
          content: [{
            type: 'text',
            text: JSON.stringify(result, null, 2),
          }],
        };
      }
      
      case 'youtube_get_playlist_items': {
        const key = args.apiKey || apiKey;
        if (!key) {
          throw new Error('API key is required. Please set it first using youtube_set_api_key or provide it as a parameter.');
        }
        
        const playlistId = extractPlaylistId(args.playlistId);
        if (!playlistId) {
          throw new Error('Invalid playlist ID or URL');
        }
        
        debugLog(`Fetching playlist items for: ${playlistId}`);
        
        const allItems = [];
        let nextPageToken = '';
        const maxResults = args.maxResults || Infinity;
        let pageCount = 0;
        
        do {
          pageCount++;
          debugLog(`Fetching page ${pageCount}...`);
          
          const response = await axios.get(`${YOUTUBE_API_BASE}/playlistItems`, {
            params: {
              part: 'snippet,contentDetails,status',
              playlistId: playlistId,
              maxResults: Math.min(50, maxResults - allItems.length),
              pageToken: nextPageToken || undefined,
              key: key,
            },
          });
          
          if (response.data.items) {
            allItems.push(...response.data.items);
            debugLog(`Fetched ${response.data.items.length} items, total: ${allItems.length}`);
          }
          
          nextPageToken = response.data.nextPageToken;
          
          if (allItems.length >= maxResults) {
            break;
          }
        } while (nextPageToken);
        
        const formattedItems = allItems.map((item, index) => ({
          position: index + 1,
          videoId: item.contentDetails.videoId,
          title: item.snippet.title,
          description: item.snippet.description,
          channelId: item.snippet.channelId,
          channelTitle: item.snippet.videoOwnerChannelTitle || item.snippet.channelTitle,
          publishedAt: item.snippet.publishedAt,
          thumbnails: item.snippet.thumbnails,
          privacyStatus: item.status?.privacyStatus,
          url: `https://www.youtube.com/watch?v=${item.contentDetails.videoId}`,
        }));
        
        debugLog(`Successfully retrieved ${formattedItems.length} playlist items`);
        
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              playlistId: playlistId,
              totalItems: formattedItems.length,
              items: formattedItems,
            }, null, 2),
          }],
        };
      }
      
      case 'youtube_get_video_info': {
        const key = args.apiKey || apiKey;
        if (!key) {
          throw new Error('API key is required.');
        }
        
        const videoId = extractVideoId(args.videoId);
        if (!videoId) {
          throw new Error('Invalid video ID or URL');
        }
        
        debugLog(`Fetching video info for: ${videoId}`);
        
        const response = await axios.get(`${YOUTUBE_API_BASE}/videos`, {
          params: {
            part: 'snippet,contentDetails,statistics,status',
            id: videoId,
            key: key,
          },
        });
        
        if (!response.data.items || response.data.items.length === 0) {
          throw new Error('Video not found');
        }
        
        const video = response.data.items[0];
        const result = {
          id: video.id,
          title: video.snippet.title,
          description: video.snippet.description,
          channelId: video.snippet.channelId,
          channelTitle: video.snippet.channelTitle,
          publishedAt: video.snippet.publishedAt,
          duration: video.contentDetails.duration,
          viewCount: video.statistics?.viewCount,
          likeCount: video.statistics?.likeCount,
          commentCount: video.statistics?.commentCount,
          privacyStatus: video.status.privacyStatus,
          thumbnails: video.snippet.thumbnails,
          tags: video.snippet.tags,
          url: `https://www.youtube.com/watch?v=${video.id}`,
        };
        
        debugLog('Video info retrieved successfully');
        
        return {
          content: [{
            type: 'text',
            text: JSON.stringify(result, null, 2),
          }],
        };
      }
      
      case 'youtube_search': {
        const key = args.apiKey || apiKey;
        if (!key) {
          throw new Error('API key is required.');
        }
        
        debugLog(`Searching for: ${args.query}`);
        
        const response = await axios.get(`${YOUTUBE_API_BASE}/search`, {
          params: {
            part: 'snippet',
            q: args.query,
            type: args.type || 'video',
            maxResults: Math.min(args.maxResults || 10, 50),
            order: args.order || 'relevance',
            key: key,
          },
        });
        
        const results = response.data.items.map(item => ({
          id: item.id.videoId || item.id.channelId || item.id.playlistId,
          kind: item.id.kind,
          title: item.snippet.title,
          description: item.snippet.description,
          channelId: item.snippet.channelId,
          channelTitle: item.snippet.channelTitle,
          publishedAt: item.snippet.publishedAt,
          thumbnails: item.snippet.thumbnails,
          url: item.id.videoId 
            ? `https://www.youtube.com/watch?v=${item.id.videoId}`
            : item.id.channelId
            ? `https://www.youtube.com/channel/${item.id.channelId}`
            : `https://www.youtube.com/playlist?list=${item.id.playlistId}`,
        }));
        
        debugLog(`Search returned ${results.length} results`);
        
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              query: args.query,
              totalResults: results.length,
              results: results,
            }, null, 2),
          }],
        };
      }
      
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    debugLog('Error occurred:', error.message);
    
    // 处理YouTube API错误
    if (error.response) {
      const apiError = error.response.data.error;
      const errorMessage = apiError ? 
        `YouTube API Error: ${apiError.message || 'Unknown error'}\nCode: ${apiError.code || 'N/A'}\nReason: ${JSON.stringify(apiError.errors || [], null, 2)}` :
        `HTTP Error ${error.response.status}: ${error.response.statusText}`;
      
      debugLog('API Error Details:', error.response.data);
      
      throw new Error(errorMessage);
    }
    
    throw error;
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('YouTube MCP server v3.0 running on stdio');
  console.error(`API Key ${apiKey ? 'is set from environment' : 'not set - use youtube_set_api_key tool'}`);
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
