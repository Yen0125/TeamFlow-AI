/**
 * ============================================================================
 * Vercel Serverless Function 入口點 (Vercel Serverless Entrypoint)
 * 檔案路徑：api/index.js
 * 核心職責：將 Vercel 的 Serverless Function 請求轉發至 server.js 的核心 API 處理器。
 *          支援 Turso libSQL 雲端資料庫與全套 RESTful API 端點。
 * ============================================================================
 */

const handleRequest = require('../server.js');

module.exports = async (req, res) => {
  return handleRequest(req, res);
};
