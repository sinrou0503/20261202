const SERVER_URL = 'https://cfchen58.synology.me:3443'; // 設定老師提供的全班共用多人伺服器網址
const APPEARANCE_MESSAGE = "floating-island:appearance"; // 設定同步玩家外觀的多人自訂訊息名稱
const APPEARANCE_REQUEST_MESSAGE = "floating-island:appearance-request"; // 設定向同房間玩家索取外觀的多人自訂訊息名稱
const characterOptions = { walker: { shirtColor: "#e8785d", hairColor: "#59443c", hat: false, backpack: true, pet: true, petColor: "#b88157" }, cyclist: { shirtColor: "#e4a941", hairColor: "#3d302a", hat: true, hatColor: "#d95f4c", backpack: false, pet: false }, player: { nickname: "小島旅人", shirtColor: "#e8785d", hairColor: "#59443c", hat: false, backpack: false, pet: false } }; // 設定路人、騎士與玩家的角色外觀
const islandSketch = function (p) { // 建立 p5.js 實例模式的浮島主程式
  let islandScene; // 保存 Three.js 場景控制器
  let viewSize = 1; // 記錄滾輪縮放比例
  let MP = null; // 保存老師提供的多人連線工具
  let playerSettings = Object.assign({}, characterOptions.player); // 保存目前玩家暱稱與外觀
  let knownRemotePlayers = new Set(); // 記錄已知的遠端玩家以索取其外觀
  function getAppearance() { // 整理要同步給其他玩家的外觀資料
    return { shirtColor: playerSettings.shirtColor, hairColor: playerSettings.hairColor, hat: playerSettings.hat, backpack: playerSettings.backpack, pet: playerSettings.pet }; // 回傳安全的角色外觀欄位
  } // 結束外觀資料整理
  function publishAppearance() { // 使用 MP.send 分享玩家外觀
    if (MP && MP.joined) MP.send(APPEARANCE_MESSAGE, Object.assign({ playerId: MP.me }, getAppearance())); // 只在已加入房間後送出自訂外觀
  } // 結束玩家外觀分享
  function updateConnectionStatus(state, detail) { // 顯示多人連線狀態
    const status = document.getElementById("connection-status"); // 取得連線狀態文字
    status.dataset.state = state; // 設定連線狀態樣式
    status.textContent = detail || (state === "online" ? "多人連線中" : state === "connecting" ? "正在連線…" : state === "offline" ? "目前離線" : "多人連線失敗"); // 顯示伺服器狀態或預設文字
  } // 結束連線狀態更新
  function appendChatMessage(message) { // 以純文字方式加入聊天訊息
    const list = document.getElementById("chat-messages"); // 取得多人聊天訊息清單
    const item = document.createElement("li"); // 建立單則聊天訊息
    item.className = message && message.sys ? "chat-system-message" : "chat-player-message"; // 依訊息種類套用樣式
    item.textContent = message && message.sys ? String(message.text || message.name || "系統訊息") : String((message && message.name) || "玩家") + "： " + String((message && message.text) || ""); // 將訊息當純文字顯示
    list.appendChild(item); // 將訊息加入聊天清單
    while (list.children.length > 40) list.firstElementChild.remove(); // 限制保留的聊天訊息數量
    list.scrollTop = list.scrollHeight; // 捲動至最新訊息
  } // 結束聊天訊息顯示
  function renderLeaderboard(players) { // 依答對題數更新即時排行榜
    const list = Array.isArray(players) ? players.filter(function (player) { return player && typeof player === "object"; }) : []; // 僅保留有效玩家資料
    const score = function (player) { const value = Number(player.n); return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0; }; // 將答對題數轉成安全的非負整數
    list.sort(function (left, right) { return score(right) - score(left); }); // 依答對題數由高至低排序
    document.getElementById("leaderboard-count").textContent = list.length + " 人"; // 顯示目前排行榜人數
    const container = document.getElementById("leaderboard-list"); // 取得排行榜項目清單
    container.replaceChildren(); // 移除上一批玩家資料
    if (list.length === 0) { const empty = document.createElement("li"); empty.className = "leaderboard-empty"; empty.textContent = "等待玩家加入…"; container.appendChild(empty); return; } // 無玩家時顯示等待提示
    list.forEach(function (player, index) { // 建立本次排行榜的每位玩家項目
      const row = document.createElement("li"); // 建立排行榜列
      row.className = "leaderboard-row" + (player.me ? " is-me" : ""); // 標記目前玩家的列
      const rank = document.createElement("span"); // 建立名次標籤
      rank.className = "leaderboard-rank"; // 套用名次樣式
      rank.textContent = String(index + 1); // 顯示目前名次
      const name = document.createElement("span"); // 建立玩家名稱
      name.className = "leaderboard-name"; // 套用名稱樣式
      name.textContent = String(player.name || "玩家") + (player.me ? "（我）" : ""); // 以純文字顯示玩家名稱與本人標記
      const correct = document.createElement("span"); // 建立答對題數文字
      correct.className = "leaderboard-score"; // 套用答題數樣式
      correct.textContent = "答對 " + score(player) + " 題"; // 顯示玩家答對題數
      row.append(rank, name, correct); // 將名次、名稱與答題數加入同一列
      container.appendChild(row); // 將玩家列加入排行榜
    }); // 結束排行榜項目建立
  } // 結束即時排行榜更新
  function setupMultiplayer(nickname) { // 註冊 MP 事件並連線到老師的共用伺服器
    MP = window.MP; // 取得老師提供的多人連線工具
    renderLeaderboard([]); // 初始化排行榜空狀態
    if (!MP) { updateConnectionStatus("error", "找不到老師提供的 mp.js"); return; } // 缺少 mp.js 時明確提示且保留單機遊玩
    MP.on("status", updateConnectionStatus); // 接收連線狀態
    MP.on("welcome", function (info) { // 接收伺服器加入房間的回覆
      if (info && info.name && info.name !== playerSettings.nickname) { playerSettings.nickname = String(info.name).slice(0, 12); document.getElementById("player-nickname").value = playerSettings.nickname; islandScene.setPlayerSettings({ nickname: playerSettings.nickname }); } // 同步伺服器調整後的暱稱
      document.getElementById("room-status").textContent = info && info.room ? "房間：" + info.room : "已加入多人房間"; // 顯示目前多人房間
      const progress = islandScene.getStampStatus(); // 取得初始答題與首次答對進度
      MP.progress(progress.count, progress.firstTryCorrectCount); // 使用 MP.progress 初始化伺服器進度
      publishAppearance(); // 分享目前玩家外觀
      MP.send(APPEARANCE_REQUEST_MESSAGE, { playerId: MP.me }); // 向房間內其他玩家索取外觀
    }); // 結束加入成功事件
    MP.on("players", function (players) { // 接收同房間玩家清單與位置
      const list = Array.isArray(players) ? players : []; // 確認玩家資料為陣列
      renderLeaderboard(list); // 即時更新名稱與答對題數
      islandScene.setRemotePlayers(list); // 更新 Three.js 中的遠端角色
      document.getElementById("online-count").textContent = "在線玩家：" + list.length; // 顯示房間內玩家數量
      const currentIds = new Set(list.filter(function (remote) { return remote && !remote.me && remote.id !== undefined; }).map(function (remote) { return String(remote.id); })); // 整理其他在線玩家編號
      const hasNewPlayer = Array.from(currentIds).some(function (id) { return !knownRemotePlayers.has(id); }); // 判斷是否有新玩家加入
      knownRemotePlayers = currentIds; // 更新目前已知的遠端玩家編號
      if (hasNewPlayer && MP.joined) MP.send(APPEARANCE_REQUEST_MESSAGE, { playerId: MP.me }); // 新玩家加入時重新索取房間內外觀
    }); // 結束玩家清單事件
    MP.on("chat", appendChatMessage); // 接收並顯示多人聊天訊息
    MP.onMessage(APPEARANCE_MESSAGE, function (appearance, sender) { // 接收其他玩家的自訂角色外觀
      if (!appearance || typeof appearance !== "object") return; // 忽略無效外觀資料
      const senderId = appearance.playerId !== undefined ? appearance.playerId : sender && typeof sender === "object" ? sender.id : sender; // 從訊息或發送者資料取得玩家編號
      if (senderId === undefined || senderId === null || String(senderId) === String(MP.me)) return; // 忽略無法識別或屬於自己的外觀
      const colorPattern = /^#[0-9a-f]{6}$/i; // 限制接收的顏色為六位十六進位色碼
      const style = { shirtColor: colorPattern.test(appearance.shirtColor) ? appearance.shirtColor : "#e8785d", hairColor: colorPattern.test(appearance.hairColor) ? appearance.hairColor : "#59443c", hat: appearance.hat === true, backpack: appearance.backpack === true, pet: appearance.pet === true }; // 僅接受安全的顏色與布林外觀欄位
      islandScene.setRemotePlayerStyle(senderId, style); // 更新對應遠端角色外觀
    }); // 結束角色外觀訊息事件
    MP.onMessage(APPEARANCE_REQUEST_MESSAGE, function (request) { // 接收新玩家的外觀索取訊息
      if (request && String(request.playerId) === String(MP.me)) return; // 不回覆自己發出的索取
      publishAppearance(); // 使用 MP.send 回覆目前角色外觀
    }); // 結束外觀索取事件
    MP.connect(SERVER_URL, { name: nickname, look: 0, room: "" }); // 使用 MP.connect 加入全班共用房間
  } // 結束多人連線初始化
  p.setup = function () { // 初始化 p5.js 畫布與場景
    const canvas = p.createCanvas(p.windowWidth, p.windowHeight); // 建立透明互動標籤畫布
    canvas.elt.classList.add("p5-overlay"); // 將 p5.js 畫布設為透明標籤圖層
    canvas.elt.setAttribute("aria-label", "集章進度與地點標籤"); // 設定 p5.js 圖層的無障礙描述
    islandScene = window.Scene3D.create(document.body, characterOptions); // 依角色設定建立島嶼 3D 場景
    const playerForm = document.getElementById("player-form"); // 取得玩家角色設定表單
    const playerPanel = document.querySelector(".player-panel"); // 取得玩家角色設定面板
    const playerPanelToggle = document.getElementById("open-player-panel"); // 取得重新開啟設定面板的按鈕
    document.getElementById("close-player-panel").addEventListener("click", function () { playerPanel.hidden = true; playerPanelToggle.hidden = false; }); // 關閉角色設定面板以露出完整地圖
    playerPanelToggle.addEventListener("click", function () { playerPanel.hidden = false; playerPanelToggle.hidden = true; }); // 重新開啟角色設定面板
    if (p.windowWidth <= 760) { playerPanel.hidden = true; playerPanelToggle.hidden = false; } // 小螢幕預設收合面板以保留地圖空間
    document.getElementById("quiz-options").addEventListener("click", function (event) { // 監聽玩家選擇的數學答案
      const option = event.target.closest("[data-option-index]"); // 取得被點選的選項按鈕
      if (!option || option.disabled) return; // 略過非選項點擊或已停用的答案
      islandScene.answerQuestion(Number(option.dataset.optionIndex)); // 將選項交由場景判斷正誤
      const progress = islandScene.getStampStatus(); // 取得答題後的正確數與首次答對數
      if (MP) MP.progress(progress.count, progress.firstTryCorrectCount); // 使用 MP.progress 回報答題進度
      updateQuizPanel(progress); // 立即更新作答回饋與進度
    }); // 結束數學選項點擊事件
    document.getElementById("quiz-continue").addEventListener("click", function () { // 監聽答對後繼續探索的操作
      islandScene.dismissQuiz(); // 關閉已答對題目的結果面板
      document.activeElement.blur(); // 將焦點移出隱藏的答題按鈕以恢復鍵盤移動
      updateQuizPanel(islandScene.getStampStatus()); // 隱藏已完成的題目面板
    }); // 結束繼續探索按鈕事件
    playerForm.addEventListener("submit", function (event) { // 監聽玩家送出的角色設定
      event.preventDefault(); // 避免表單重新載入頁面
      playerSettings = { nickname: document.getElementById("player-nickname").value.trim().slice(0, 12) || "玩家", shirtColor: document.getElementById("player-shirt").value, hairColor: document.getElementById("player-hair").value, hat: document.getElementById("player-hat").checked, backpack: document.getElementById("player-backpack").checked, pet: document.getElementById("player-pet").checked }; // 讀取並限制暱稱長度與角色外觀設定
      document.getElementById("player-nickname").value = playerSettings.nickname; // 將限制後暱稱更新回輸入欄位
      islandScene.setPlayerSettings(playerSettings); // 套用暱稱、顏色與配件設定
      if (MP) MP.rename(playerSettings.nickname); // 使用 MP.rename 更新多人暱稱並重新加入
      playerPanel.hidden = true; // 套用設定後收合面板以露出地圖
      playerPanelToggle.hidden = false; // 顯示重新開啟設定面板的按鈕
    }); // 結束玩家設定表單事件
    document.getElementById("chat-form").addEventListener("submit", function (event) { event.preventDefault(); const input = document.getElementById("chat-input"); const text = input.value.trim(); if (!text) return; if (MP && MP.joined) MP.chat(text); else appendChatMessage({ sys: true, text: "尚未連上多人伺服器，訊息未送出。" }); input.value = ""; }); // 使用 MP.chat 傳送多人聊天訊息
    playerSettings.nickname = document.getElementById("player-nickname").value.trim().slice(0, 12) || "玩家"; // 讀取符合伺服器長度限制的初始暱稱
    document.getElementById("player-nickname").value = playerSettings.nickname; // 將初始暱稱限制更新回輸入欄位
    setupMultiplayer(playerSettings.nickname); // 使用老師提供的 MP.connect 加入全班共用伺服器
  }; // 結束 p5.js 初始化程序
  p.draw = function () { // 以 p5.js 實例模式作為場景主迴圈
    p.clear(); // 清除 p5.js 畫布背景以保持 3D 場景可見
    if (!islandScene) return; // 場景尚未初始化時結束繪製
    const inputFocused = document.activeElement && document.activeElement.matches("input, button, textarea, select"); // 判斷玩家是否正在操作介面
    const horizontal = inputFocused ? 0 : (p.keyIsDown(p.RIGHT_ARROW) || p.keyIsDown(68) ? 1 : 0) - (p.keyIsDown(p.LEFT_ARROW) || p.keyIsDown(65) ? 1 : 0); // 讀取方向鍵或 A/D 水平輸入
    const forward = inputFocused ? 0 : (p.keyIsDown(p.UP_ARROW) || p.keyIsDown(87) ? 1 : 0) - (p.keyIsDown(p.DOWN_ARROW) || p.keyIsDown(83) ? 1 : 0); // 讀取方向鍵或 W/S 前後輸入
    islandScene.movePlayerByInput(horizontal, forward, Math.min(p.deltaTime / 1000, 0.05)); // 依攝影機角度更新方向鍵移動
    islandScene.render(p.deltaTime / 1000); // 更新角色、攝影機、集章與 Three.js 畫面
    const playerPosition = islandScene.getPlayerState(); // 取得玩家目前座標與面向角度
    if (MP) MP.move(playerPosition.x, playerPosition.z, playerPosition.r); // 使用 MP.move 同步玩家位置與面向
    const markers = islandScene.getStampMarkers(); // 取得集章標籤的投影座標
    const status = islandScene.getStampStatus(); // 取得數學答題進度與目前題目
    drawStampOverlay(p, markers, status); // 使用 p5.js 繪製集章標籤與進度
    updateQuizPanel(status); // 更新數學題目、答題回饋與完成按鈕
  }; // 結束 p5.js 主繪製迴圈
  p.mouseWheel = function (event) { // 以滑鼠滾輪調整視野大小
    viewSize = p.constrain(viewSize + event.delta * 0.001, 0.55, 2.2); // 限制縮放比例範圍
    if (islandScene) islandScene.setViewSize(viewSize); // 將縮放比例套用到攝影機
    return false; // 阻止網頁隨滾輪捲動
  }; // 結束滾輪縮放事件
  p.windowResized = function () { // 視窗改變大小時同步 p5.js 與 Three.js
    p.resizeCanvas(p.windowWidth, p.windowHeight); // 更新 p5.js 畫布尺寸
    if (islandScene) islandScene.resize(p.windowWidth, p.windowHeight); // 更新 Three.js 攝影機與畫布尺寸
  }; // 結束視窗尺寸事件
}; // 結束 p5.js 實例模式程式
function drawStampOverlay(p, markers, status) { // 使用 p5.js 繪製集章介面
  p.push(); // 保存 p5.js 繪圖狀態
  p.rectMode(p.CENTER); // 將標籤膠囊以中心點定位
  p.textAlign(p.CENTER, p.CENTER); // 將標籤文字置中
  p.textFont("sans-serif"); // 設定標籤字型
  markers.forEach(function (marker) { // 逐一繪製鏡頭內的集章標籤
    if (!marker.visible) return; // 略過目前看不到的標籤
    p.stroke(255, 220); // 設定標籤連接線顏色
    p.strokeWeight(1); // 設定標籤連接線粗細
    p.line(marker.groundX, marker.groundY, marker.x, marker.y + 16); // 連接標籤與地面集章圈
    p.noStroke(); // 移除膠囊標籤外框
    p.fill(255, 250); // 設定白色膠囊標籤底色
    p.rect(marker.x, marker.y, 120, 34, 17); // 繪製白色圓角膠囊標籤
    p.fill(marker.correct ? "#47895f" : marker.wrong ? "#c65b58" : "#df8135"); // 依答題狀態設定集章編號顏色
    p.textSize(12); // 設定標籤字級
    p.text(String(marker.id).padStart(2, "0"), marker.x - 42, marker.y); // 繪製集章編號
    p.fill("#35545a"); // 設定集章名稱文字顏色
    p.textSize(13); // 設定集章名稱字級
    p.text(marker.name, marker.x + 14, marker.y); // 繪製集章地點名稱
  }); // 結束集章標籤繪製
  p.rectMode(p.CORNER); // 將進度資訊卡改為左上角定位
  const margin = p.constrain(p.windowWidth * 0.05, 22, 64); // 計算左上角進度卡邊距
  const progressY = p.constrain(p.windowHeight * 0.2, 120, 158); // 將進度卡放在標題下方
  p.fill(255, 238); // 設定進度資訊卡白色底色
  p.noStroke(); // 移除進度卡外框
  p.rect(margin, progressY, 238, 38, 19); // 繪製左上角答題進度膠囊
  p.textAlign(p.LEFT, p.CENTER); // 將進度文字靠左對齊
  p.fill("#45676b"); // 設定進度說明文字顏色
  p.textSize(12); // 設定進度說明字級
  p.text("答對進度", margin + 12, progressY + 19); // 繪製答題進度標題
  status.progress.forEach(function (answerState, index) { // 逐一繪製五題的作答狀態
    const markerX = margin + 107 + index * 23; // 計算進度符號水平位置
    p.fill(answerState === "correct" ? "#5b9c75" : answerState === "wrong" ? "#c65b58" : "#edf3ef"); // 依作答結果設定進度圓底色
    p.stroke(answerState === "pending" ? "#c7d8d1" : answerState === "wrong" ? "#c65b58" : "#5b9c75"); // 設定進度圓外框顏色
    p.strokeWeight(1); // 設定進度圓外框粗細
    p.circle(markerX, progressY + 19, 19); // 繪製單題進度圓
    p.noStroke(); // 移除進度符號外框
    p.fill(answerState === "pending" ? "#78928b" : "#ffffff"); // 設定進度符號文字顏色
    p.textAlign(p.CENTER, p.CENTER); // 將進度符號置中
    p.textSize(11); // 設定進度符號字級
    p.text(answerState === "correct" ? "✓" : answerState === "wrong" ? "×" : String(index + 1), markerX, progressY + 19); // 顯示答對勾號、答錯叉號或題號
  }); // 結束單題進度繪製
  if (status.complete) { // 判斷五個集章點是否全部完成
    p.rectMode(p.CENTER); // 將完成提示置於畫面中央
    p.fill(255, 245); // 設定完成提示底色
    p.rect(p.windowWidth / 2, p.windowHeight * 0.5, Math.min(p.windowWidth - 40, 330), 54, 27); // 繪製完成提示膠囊
    p.fill("#43845e"); // 設定完成訊息文字顏色
    p.textAlign(p.CENTER, p.CENTER); // 將完成訊息置中
    p.textSize(17); // 設定完成訊息字級
    p.text("恭喜！五題數學題全部答對！", p.windowWidth / 2, p.windowHeight * 0.5); // 顯示全部答對完成訊息
  } // 結束全部集章提示
  p.pop(); // 還原 p5.js 繪圖狀態
} // 結束 p5.js 集章介面繪製
function updateQuizPanel(status) { // 更新地點數學題目與作答結果面板
  const panel = document.getElementById("quiz-panel"); // 取得數學題目面板
  if (!status.activeQuiz) { // 判斷目前是否沒有需要顯示的題目
    panel.hidden = true; // 沒有待答題目時隱藏面板
    return; // 結束題目面板更新
  } // 結束沒有待答題目的判斷
  const quiz = status.activeQuiz; // 取得目前題目資料
  panel.hidden = false; // 顯示題目面板
  if (panel.dataset.quizId !== String(quiz.id)) { // 只在切換題目時更新題幹與選項
    panel.dataset.quizId = String(quiz.id); // 記錄目前顯示的題目編號
    document.getElementById("quiz-location").textContent = String(quiz.id).padStart(2, "0") + " · " + quiz.name; // 顯示題目地點名稱
    document.getElementById("quiz-question").textContent = quiz.question; // 顯示數學題目
    const optionList = document.getElementById("quiz-options"); // 取得答案選項容器
    optionList.replaceChildren(); // 清除前一題的選項
    quiz.options.forEach(function (answer, index) { // 逐一建立四個答案選項
      const button = document.createElement("button"); // 建立答案按鈕
      button.type = "button"; // 避免答案按鈕送出其他表單
      button.className = "quiz-option"; // 套用答案按鈕樣式
      button.dataset.optionIndex = String(index); // 儲存答案索引供事件處理
      button.textContent = String.fromCharCode(65 + index) + "．" + answer; // 顯示選項代號與內容
      optionList.appendChild(button); // 將答案按鈕加入面板
    }); // 結束四個答案選項建立
  } // 結束題目內容更新
  document.querySelectorAll("#quiz-options .quiz-option").forEach(function (button) { // 更新目前題目的選項狀態
    const index = Number(button.dataset.optionIndex); // 取得選項編號
    button.disabled = quiz.correct; // 答對後停用選項以避免重複作答
    button.classList.toggle("is-wrong", quiz.lastAnswerCorrect === false && quiz.lastAnswer === index); // 標記最近一次答錯的選項
    button.classList.toggle("is-correct", quiz.correct && quiz.answer === index); // 答對後標記正確選項
  }); // 結束選項狀態更新
  const feedback = document.getElementById("quiz-feedback"); // 取得作答回饋文字
  feedback.textContent = quiz.correct ? "✓ 答對了！這個地點已完成。" : quiz.lastAnswerCorrect === false ? "✕ 答錯了，請再試一次。" : "請選出正確答案。"; // 顯示勾號、叉號或作答提示
  feedback.classList.toggle("is-correct", quiz.correct); // 依答題結果套用正確回饋顏色
  feedback.classList.toggle("is-wrong", quiz.lastAnswerCorrect === false && !quiz.correct); // 答錯時套用錯誤回饋顏色
  document.getElementById("quiz-continue").hidden = !quiz.correct; // 僅在答對後顯示繼續探索按鈕
} // 結束數學題目面板更新
new p5(islandSketch); // 啟動 p5.js 實例模式主迴圈
