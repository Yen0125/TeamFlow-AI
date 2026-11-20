/**
 * ============================================================================
 * Vercel Serverless Function 萬用動態路由 (Catch-All API Route)
 * 檔案路徑：api/[...all].js
 * 核心職責：捕獲所有 /api/* (例如 /api/auth/login, /api/projects/:id) 請求
 *          並轉發至 server.js 核心處理器。
 * ============================================================================
 */

const handleRequest = require('../server.js');

module.exports = async (req, res) => {
  return handleRequest(req, res);
};
