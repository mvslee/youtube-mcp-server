#!/usr/bin/env node
import axios from 'axios';

const API_KEY = process.env.YOUTUBE_API_KEY;

if (!API_KEY) {
  console.error('❌ 错误：未设置 YOUTUBE_API_KEY 环境变量');
  process.exit(1);
}

console.log('🧪 测试YouTube API密钥...');
console.log(`API密钥: ${API_KEY.substring(0, 10)}...${API_KEY.substring(API_KEY.length - 4)}`);

async function testAPI() {
  try {
    // 测试搜索API
    console.log('\n📍 测试搜索API...');
    const searchResponse = await axios.get('https://www.googleapis.com/youtube/v3/search', {
      params: {
        part: 'snippet',
        q: 'test',
        type: 'video',
        maxResults: 1,
        key: API_KEY,
      },
    });
    console.log('✅ 搜索API工作正常');
    
    // 测试播放列表API
    console.log('\n📍 测试播放列表API...');
    const playlistResponse = await axios.get('https://www.googleapis.com/youtube/v3/playlists', {
      params: {
        part: 'snippet',
        id: 'PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf',
        key: API_KEY,
      },
    });
    console.log('✅ 播放列表API工作正常');
    
    console.log('\n🎉 所有测试通过！API密钥有效。');
    
  } catch (error) {
    console.error('\n❌ API测试失败:');
    if (error.response) {
      console.error(`HTTP ${error.response.status}: ${error.response.statusText}`);
      console.error('错误详情:', JSON.stringify(error.response.data, null, 2));
    } else {
      console.error(error.message);
    }
    process.exit(1);
  }
}

testAPI();
