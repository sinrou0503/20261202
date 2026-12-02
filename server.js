const express = require("express"); // 載入 Express 網頁伺服器
const http = require("node:http"); // 載入 Node.js 內建 HTTP 伺服器
const path = require("node:path"); // 載入 Node.js 內建路徑處理工具
const { timingSafeEqual } = require("node:crypto"); // 載入安全比較老師密碼的工具
const { Server } = require("socket.io"); // 載入 Socket.IO 即時通訊伺服器
const app = express(); // 建立 Express 應用程式
const httpServer = http.createServer(app); // 建立共用 HTTP 與 Socket.IO 的伺服器
const publicDirectory = path.join(__dirname, "public"); // 設定公開網頁資料夾路徑
const libraryDirectory = path.join(__dirname, "libraries"); // 設定現有前端函式庫資料夾路徑
const minimumCharacterId = 1; // 設定可選角色編號下限
const maximumCharacterId = 5; // 設定可選角色編號上限
const questionTotal = 6; // 設定一局遊戲的總題數
const coordinateLimit = 13; // 設定玩家水平位置的最大絕對值
const depthLimit = 4; // 設定玩家深度位置的最大絕對值
const facingLimit = Math.PI; // 設定玩家面向角度的最大絕對值並以弧度表示
const teacherKey = process.env.TEACHER_KEY || ""; // 讀取僅供老師重設遊戲的環境密碼
const allowedOrigins = (process.env.ALLOW_ORIGIN || "").split(",").map(function (origin) { return origin.trim(); }).filter(Boolean).map(function (origin) { const parsed = new URL(origin); if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("ALLOW_ORIGIN 只接受 http 或 https 網址"); return parsed.origin; }); // 讀取並驗證以逗號分隔的跨網域來源
const appPort = process.env.PORT ? Number(process.env.PORT) : 3000; // 讀取 PORT 環境變數或使用預設埠號
if (!Number.isInteger(appPort) || appPort < 1 || appPort > 65535) throw new Error("PORT 必須是 1 到 65535 之間的整數"); // 在埠號無效時明確停止啟動
app.disable("x-powered-by"); // 隱藏 Express 版本資訊回應標頭
app.use(express.static(publicDirectory, { index: "index.html", maxAge: "1h" })); // 從 public 資料夾提供網站頁面
app.get("/scene.js", function (_request, response) { response.sendFile(path.join(__dirname, "scene.js")); }); // 提供專案根目錄的 Three.js 場景程式
app.get("/sketch.js", function (_request, response) { response.sendFile(path.join(__dirname, "sketch.js")); }); // 提供專案根目錄的 p5.js 主程式
app.get("/style.css", function (_request, response) { response.sendFile(path.join(__dirname, "style.css")); }); // 提供專案根目錄的網頁樣式
app.use("/libraries", express.static(libraryDirectory, { maxAge: "1h" })); // 提供現有 p5.js 前端函式庫
function isAllowedOrigin(request) { // 判斷 Socket.IO 請求是否來自允許的來源
  const origin = request.headers.origin; // 取得瀏覽器傳來的來源網址
  if (!origin) return true; // 允許沒有 Origin 標頭的同機用戶端或命令列工具
  if (allowedOrigins.includes(origin)) return true; // 允許環境變數列出的跨網域來源
  const forwardedProtocol = String(request.headers["x-forwarded-proto"] || "").split(",")[0].trim(); // 取得反向代理提供的連線協定
  const forwardedHost = String(request.headers["x-forwarded-host"] || request.headers.host || "").split(",")[0].trim(); // 取得反向代理或目前伺服器網域
  const protocol = forwardedProtocol || (request.socket.encrypted ? "https" : "http"); // 推斷目前連線使用的協定
  return origin === protocol + "://" + forwardedHost; // 只額外允許同源網頁連線
} // 結束跨網域來源檢查
const socketOptions = { allowRequest: function (request, callback) { callback(null, isAllowedOrigin(request)); } }; // 限制 Socket.IO 握手只能使用同源或設定允許的網域
if (allowedOrigins.length > 0) socketOptions.cors = { origin: allowedOrigins, methods: ["GET", "POST"] }; // 只有明確設定時才開啟跨網域存取
const io = new Server(httpServer, socketOptions); // 建立 Socket.IO 伺服器並套用來源限制
const players = new Map(); // 在記憶體保存目前連線的玩家狀態
const leaderboard = []; // 在記憶體保存本局已完成玩家排行榜
let nextFinishOrder = 0; // 記錄下一個完成順序編號
function isObject(value) { // 確認玩家資料是一般物件而非空值或陣列
  return value !== null && typeof value === "object" && !Array.isArray(value); // 回傳資料型別檢查結果
} // 結束物件格式檢查
function reportSocketError(socket, eventName, message) { // 將資料錯誤明確回傳給送件玩家
  socket.emit("server:error", { event: eventName, message: message }); // 傳送不含敏感資料的錯誤訊息
} // 結束錯誤回報函式
function playerSnapshot(player) { // 建立可安全廣播的玩家狀態副本
  return { id: player.id, nickname: player.nickname, characterId: player.characterId, x: player.x, z: player.z, facing: player.facing, correctCount: player.correctCount, firstTryCorrectCount: player.firstTryCorrectCount, completed: player.completed, finishOrder: player.finishOrder, elapsedMs: player.elapsedMs }; // 回傳同步所需的公開欄位
} // 結束玩家狀態副本建立
function broadcastPlayers() { // 廣播目前所有連線玩家的位置與答題狀態
  io.emit("players", Array.from(players.values(), playerSnapshot)); // 將玩家狀態傳給所有遊戲連線
} // 結束玩家狀態廣播
function broadcastRank() { // 廣播本局已完成玩家的排行榜
  const ranking = leaderboard.slice().sort(function (left, right) { return left.finishOrder - right.finishOrder; }); // 依伺服器記錄的完成先後排序
  io.emit("rank", ranking); // 將最新排行榜傳給所有遊戲連線
} // 結束排行榜廣播
function isValidNickname(nickname) { // 檢查暱稱是否為安全且不超過十二個字
  return typeof nickname === "string" && Array.from(nickname.trim()).length > 0 && Array.from(nickname.trim()).length <= 12 && !/[\u0000-\u001f\u007f]/.test(nickname); // 以 Unicode 字元數量檢查暱稱長度並拒絕控制字元
} // 結束暱稱範圍檢查
function hasSameTeacherKey(receivedKey) { // 以固定時間比較老師密碼
  if (!teacherKey || typeof receivedKey !== "string" || receivedKey.length > 256) return false; // 未設定密碼或收到無效資料時拒絕重設
  const expectedBuffer = Buffer.from(teacherKey); // 將環境密碼轉成位元組
  const receivedBuffer = Buffer.from(receivedKey); // 將玩家提供的密碼轉成位元組
  return expectedBuffer.length === receivedBuffer.length && timingSafeEqual(expectedBuffer, receivedBuffer); // 等長時使用固定時間函式比較密碼
} // 結束老師密碼檢查
function resetRound() { // 清除排行榜並重設所有連線玩家的新一局資料
  const resetAt = Date.now(); // 以伺服器時間記錄新一局重設時刻
  leaderboard.length = 0; // 清除記憶體中的排行榜紀錄
  nextFinishOrder = 0; // 將完成順序編號歸零
  players.forEach(function (player) { player.correctCount = 0; player.firstTryCorrectCount = 0; player.completed = false; player.finishOrder = null; player.elapsedMs = null; player.joinedAt = resetAt; }); // 重設目前所有玩家的答題與計時狀態
  io.emit("round-reset", { resetAt: new Date(resetAt).toISOString() }); // 通知所有玩家新一局已開始
  broadcastRank(); // 即時廣播已清空的排行榜
  broadcastPlayers(); // 即時廣播重設後的玩家狀態
} // 結束新一局重設
io.on("connection", function (socket) { // 接受新的 Socket.IO 玩家連線
  socket.emit("rank", leaderboard.slice().sort(function (left, right) { return left.finishOrder - right.finishOrder; })); // 新連線時先傳送目前排行榜
  socket.on("join", function (payload) { // 接收玩家加入遊戲事件
    if (!isObject(payload)) return reportSocketError(socket, "join", "加入資料格式錯誤"); // 拒絕非物件格式的加入資料
    const nickname = typeof payload.nickname === "string" ? payload.nickname.trim() : ""; // 取得並清除暱稱首尾空白
    if (!isValidNickname(nickname)) return reportSocketError(socket, "join", "暱稱必須為 1 到 12 個字且不能含控制字元"); // 檢查暱稱長度與內容
    if (!Number.isInteger(payload.characterId) || payload.characterId < minimumCharacterId || payload.characterId > maximumCharacterId) return reportSocketError(socket, "join", "角色編號必須是 1 到 5 之間的整數"); // 檢查角色編號範圍
    if (players.has(socket.id)) return reportSocketError(socket, "join", "此連線已加入遊戲"); // 避免同一連線重複建立玩家
    const joinedAt = Date.now(); // 以伺服器時間記錄玩家加入時刻
    const player = { id: socket.id, nickname: nickname, characterId: payload.characterId, x: 0, z: 0, facing: 0, correctCount: 0, firstTryCorrectCount: 0, completed: false, finishOrder: null, elapsedMs: null, joinedAt: joinedAt }; // 建立伺服器管理的玩家資料
    players.set(socket.id, player); // 將玩家加入記憶體狀態表
    socket.emit("joined", { id: socket.id, startedAt: new Date(joinedAt).toISOString(), questionTotal: questionTotal }); // 回傳玩家識別碼與本局題數
    broadcastPlayers(); // 玩家加入後即時同步全體玩家狀態
  }); // 結束玩家加入事件處理
  socket.on("move", function (payload) { // 接收玩家位置與面向更新事件
    const player = players.get(socket.id); // 取得目前連線對應的玩家
    if (!player) return reportSocketError(socket, "move", "請先送出 join 加入遊戲"); // 拒絕尚未加入的玩家移動
    if (!isObject(payload) || !Number.isFinite(payload.x) || !Number.isFinite(payload.z) || !Number.isFinite(payload.facing)) return reportSocketError(socket, "move", "位置與面向必須是有效數字"); // 檢查座標與面向的資料型別
    if (Math.abs(payload.x) > coordinateLimit || Math.abs(payload.z) > depthLimit || Math.abs(payload.facing) > facingLimit) return reportSocketError(socket, "move", "位置超出地圖或面向超出 -π 到 π 弧度"); // 檢查座標與面向的合理範圍
    player.x = payload.x; // 更新玩家水平座標
    player.z = payload.z; // 更新玩家深度座標
    player.facing = payload.facing; // 更新玩家面向角度
  }); // 結束玩家位置更新事件
  socket.on("progress", function (payload) { // 接收玩家答對與首次答對題數
    const player = players.get(socket.id); // 取得目前連線對應的玩家
    if (!player) return reportSocketError(socket, "progress", "請先送出 join 加入遊戲"); // 拒絕尚未加入的玩家進度
    if (!isObject(payload) || !Number.isInteger(payload.correctCount) || !Number.isInteger(payload.firstTryCorrectCount)) return reportSocketError(socket, "progress", "答對題數與首次答對題數必須是整數"); // 檢查答題進度的資料型別
    if (payload.correctCount < 0 || payload.correctCount > questionTotal || payload.firstTryCorrectCount < 0 || payload.firstTryCorrectCount > payload.correctCount) return reportSocketError(socket, "progress", "答對題數須為 0 到 6，首次答對數不得高於答對總數"); // 檢查答題進度上下限與相依關係
    if (payload.correctCount < player.correctCount || payload.firstTryCorrectCount < player.firstTryCorrectCount) return reportSocketError(socket, "progress", "答題進度不可倒退"); // 防止玩家把已累積進度改小
    if (player.completed && (payload.correctCount !== player.correctCount || payload.firstTryCorrectCount !== player.firstTryCorrectCount)) return reportSocketError(socket, "progress", "本局已完成，答題紀錄不可再修改"); // 保護已完成的伺服器排行榜資料
    player.correctCount = payload.correctCount; // 更新伺服器保存的答對題數
    player.firstTryCorrectCount = payload.firstTryCorrectCount; // 更新伺服器保存的首次答對題數
    if (player.correctCount === questionTotal && !player.completed) { // 判斷玩家是否首次答對全部六題
      const completedAt = Date.now(); // 以伺服器時間記錄完成時刻與順序
      player.completed = true; // 標記玩家已完成本局
      player.finishOrder = nextFinishOrder + 1; // 設定伺服器決定的完成名次
      nextFinishOrder = player.finishOrder; // 更新下一位玩家的順序計數
      player.elapsedMs = Math.max(0, completedAt - player.joinedAt); // 計算玩家從加入到完成的伺服器用時
      leaderboard.push({ id: player.id, nickname: player.nickname, characterId: player.characterId, correctCount: player.correctCount, firstTryCorrectCount: player.firstTryCorrectCount, finishOrder: player.finishOrder, elapsedMs: player.elapsedMs, finishedAt: new Date(completedAt).toISOString() }); // 將完成資料加入記憶體排行榜
      broadcastRank(); // 排行榜變更時立即廣播最新結果
    } // 結束全部答對完成處理
  }); // 結束答題進度事件
  socket.on("reset", function (payload) { // 接收老師要求重設新一局的事件
    if (!isObject(payload) || !hasSameTeacherKey(payload.key)) return reportSocketError(socket, "reset", teacherKey ? "老師密碼錯誤或格式無效" : "伺服器尚未設定 TEACHER_KEY"); // 驗證老師密碼並明確拒絕未授權重設
    resetRound(); // 通過密碼驗證後清空排行榜並重設玩家進度
  }); // 結束老師重設事件
  socket.on("disconnect", function () { // 玩家斷線時清除目前連線狀態
    players.delete(socket.id); // 從記憶體玩家狀態表移除離線玩家
    broadcastPlayers(); // 即時通知其他玩家名單已更新
  }); // 結束玩家斷線處理
}); // 結束 Socket.IO 連線事件註冊
const playerBroadcastTimer = setInterval(broadcastPlayers, 100); // 每 0.1 秒向所有玩家廣播最新位置
playerBroadcastTimer.unref(); // 讓計時器不阻止伺服器正常結束
httpServer.on("error", function (error) { console.error("伺服器啟動失敗：" + error.message); }); // 明確顯示 HTTP 伺服器啟動錯誤
httpServer.listen(appPort, "0.0.0.0", function () { console.log("浮島公園多人伺服器已啟動：http://localhost:" + appPort); }); // 在所有網路介面啟動多人遊戲伺服器
