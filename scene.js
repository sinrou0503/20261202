(function () { // 建立場景模組並避免污染全域變數
  const THREE = window.THREE; // 取得頁面載入的 Three.js
  const makeMaterial = (color, roughness) => new THREE.MeshStandardMaterial({ color: color, roughness: roughness === undefined ? 0.82 : roughness }); // 建立標準材質
  const ISLAND_RADIUS = 4.6; // 設定三角形浮島外接圓半徑
  const ISLAND_WALK_RADIUS = 4.35; // 預留平台邊緣安全距離
  const ISLAND_CENTERS = [{ x: -6, z: 3.5 }, { x: 6, z: 3.5 }, { x: 0, z: -6.9 }]; // 將三座浮島排列成等邊三角形
  const BRIDGE_PAIRS = [[0, 1], [1, 2], [2, 0]]; // 設定三條橋連接三座島嶼的每一條邊
  const BRIDGE_WIDTH = 2.25; // 設定三條橋一致的通行寬度
  const BRIDGE_LAYOUTS = BRIDGE_PAIRS.map(function (pair) { return createBridgeLayout(ISLAND_CENTERS[pair[0]], ISLAND_CENTERS[pair[1]]); }); // 預先計算三條橋的方向與端點
  function createScene(characterOptions) { // 建立包含可設定角色的 3D 場景物件
    const scene = new THREE.Scene(); // 建立主場景
    scene.background = new THREE.Color("#c8e8ed"); // 設定淡藍天空背景
    scene.fog = new THREE.Fog("#c8e8ed", 72, 150); // 加入柔和遠景霧氣
    const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 150); // 建立透視攝影機
    const target = new THREE.Vector3(0, 0, 0); // 設定攝影機注視中心
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false }); // 建立抗鋸齒 WebGL 畫布
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); // 限制像素比例以兼顧效能
    renderer.setSize(window.innerWidth, window.innerHeight); // 設定畫布尺寸
    renderer.shadowMap.enabled = true; // 啟用陰影
    renderer.shadowMap.type = THREE.PCFSoftShadowMap; // 使用柔和陰影
    renderer.outputEncoding = THREE.sRGBEncoding; // 使用正確的色彩輸出
    renderer.toneMapping = THREE.ACESFilmicToneMapping; // 套用柔和色調映射
    renderer.toneMappingExposure = 0.68; // 微調畫面曝光
    renderer.domElement.className = "three-canvas"; // 標記 Three.js 畫布樣式
    renderer.domElement.setAttribute("aria-label", "淡藍水面上的低多邊形島嶼公園"); // 提供畫布無障礙描述
    document.body.appendChild(renderer.domElement); // 將 3D 畫布放入網頁
    scene.add(new THREE.HemisphereLight("#ffffff", "#9abac1", 0.7)); // 加入柔和環境光
    const sunlight = new THREE.DirectionalLight("#fff5d8", 1.35); // 建立暖色方向光
    sunlight.position.set(-10, 22, 12); // 設定右上方光源位置
    sunlight.castShadow = true; // 讓方向光產生陰影
    sunlight.shadow.mapSize.set(2048, 2048); // 提高陰影貼圖解析度
    sunlight.shadow.camera.left = -24; // 設定陰影相機左界
    sunlight.shadow.camera.right = 24; // 設定陰影相機右界
    sunlight.shadow.camera.top = 24; // 設定陰影相機上界
    sunlight.shadow.camera.bottom = -24; // 設定陰影相機下界
    sunlight.shadow.bias = -0.00035; // 減少陰影表面瑕疵
    sunlight.shadow.radius = 5; // 柔化陰影邊緣
    scene.add(sunlight); // 將方向光加入場景
    const waterMaterial = new THREE.MeshStandardMaterial({ color: "#61b8c9", emissive: "#286b7a", emissiveIntensity: 0.24, roughness: 0.32 }); // 建立帶有水藍色光澤的水面材質
    const water = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), waterMaterial); // 建立淡藍色水面
    water.rotation.x = -Math.PI / 2; // 將水面轉為水平
    water.position.y = -0.43; // 將水面放在平台下方
    water.receiveShadow = true; // 讓水面接收柔和陰影
    scene.add(water); // 將水面加入場景
    const stripeTexture = createStripeTexture(); // 建立平台側面斜紋貼圖
    const walkableSurfaces = []; // 記錄玩家可以行走的平台與橋面
    const obstacles = []; // 記錄樹木、長椅、路燈與欄杆的碰撞範圍
    ISLAND_CENTERS.forEach(function (center, index) { // 逐一建立三角形浮島
      addPlatform(scene, center, index, stripeTexture, walkableSurfaces); // 建立浮島並記錄可行走表面
    }); // 結束平台建立迴圈
    BRIDGE_LAYOUTS.forEach(function (bridge) { addBridge(scene, bridge, walkableSurfaces, obstacles); }); // 建立環繞三角島群的三條橋
    ISLAND_CENTERS.forEach(function (center, index) { // 逐一佈置各座島上的景物
      addTree(scene, center.x - 1.55, center.z + 0.25, index === 1, obstacles); // 放置綠色或紫色低多邊形樹
      addTree(scene, center.x + 1.55, center.z + 0.25, index === 2, obstacles); // 放置第二棵低多邊形樹
      addBench(scene, center.x, center.z - 1.55, obstacles); // 在島嶼下半部放置木製長椅
      addLamp(scene, center.x, center.z + 2.35, obstacles); // 在島嶼上半部放置公園路燈
      addShrubs(scene, center, index); // 沿三角平台內側放置不阻擋通行的裝飾花叢
    }); // 結束景物佈置迴圈
    const movers = [createWalker(scene, characterOptions && characterOptions.walker, BRIDGE_LAYOUTS[0]), createCyclist(scene, characterOptions && characterOptions.cyclist, BRIDGE_LAYOUTS[1])]; // 讓行人與騎士沿不同橋梁往返
    const stamps = createStamps(scene, BRIDGE_LAYOUTS); // 在島嶼與橋面上建立五個數學集章地點
    return { scene: scene, camera: camera, renderer: renderer, target: target, movers: movers, walkableSurfaces: walkableSurfaces, obstacles: obstacles, stamps: stamps }; // 回傳場景元件
  } // 結束場景建立函式
  function createStripeTexture() { // 繪製黃黑斜條紋材質
    const canvas = document.createElement("canvas"); // 建立離屏畫布
    canvas.width = 256; // 設定貼圖寬度
    canvas.height = 128; // 設定貼圖高度
    const context = canvas.getContext("2d"); // 取得 2D 繪圖環境
    context.fillStyle = "#f4c542"; // 設定黃色底色
    context.fillRect(0, 0, canvas.width, canvas.height); // 填滿黃色背景
    context.strokeStyle = "#263238"; // 設定深灰黑條紋
    context.lineWidth = 28; // 設定斜條紋粗細
    for (let x = -128; x < 384; x += 56) { // 逐條繪製斜線
      context.beginPath(); // 開始繪製單一線段
      context.moveTo(x, 128); // 設定線段起點
      context.lineTo(x + 128, 0); // 設定線段終點
      context.stroke(); // 繪製斜條紋
    } // 結束斜線繪製迴圈
    const texture = new THREE.CanvasTexture(canvas); // 將畫布轉為 Three.js 貼圖
    texture.wrapS = THREE.RepeatWrapping; // 允許貼圖水平重複
    texture.wrapT = THREE.RepeatWrapping; // 允許貼圖垂直重複
    texture.repeat.set(2, 1); // 設定貼圖重複密度
    texture.encoding = THREE.sRGBEncoding; // 設定貼圖色彩空間
    return texture; // 回傳斜紋貼圖
  } // 結束貼圖建立函式
  function getTriangleVertices(center, radius) { // 依圓周半徑計算三角浮島的三個頂點
    return [0, 2, 4].map(function (step) { const angle = step * Math.PI / 3; return { x: center.x + Math.sin(angle) * radius, z: center.z + Math.cos(angle) * radius }; }); // 以一個朝向正 Z 的頂點建立等邊三角形
  } // 結束三角形頂點計算
  function getTriangleBoundaryPoint(center, direction, radius) { // 計算從浮島中心朝指定方向碰到三角邊界的位置
    const vertices = getTriangleVertices(center, radius); // 取得三角形邊界頂點
    let nearestDistance = Infinity; // 保存最近的射線交點距離
    for (let index = 0; index < vertices.length; index += 1) { // 逐一檢查三角形的三條邊
      const start = vertices[index]; // 取得目前邊的起點
      const end = vertices[(index + 1) % vertices.length]; // 取得目前邊的終點
      const edgeX = end.x - start.x; // 計算邊的水平向量
      const edgeZ = end.z - start.z; // 計算邊的深度向量
      const offsetX = start.x - center.x; // 計算邊起點相對浮島中心的水平距離
      const offsetZ = start.z - center.z; // 計算邊起點相對浮島中心的深度距離
      const denominator = direction.x * edgeZ - direction.z * edgeX; // 計算射線與邊的二維叉積
      if (Math.abs(denominator) < 0.000001) continue; // 略過與射線平行的邊
      const distance = (offsetX * edgeZ - offsetZ * edgeX) / denominator; // 計算射線交點距離
      const edgeRatio = (offsetX * direction.z - offsetZ * direction.x) / denominator; // 計算交點在邊上的比例
      if (distance > 0 && edgeRatio >= 0 && edgeRatio <= 1) nearestDistance = Math.min(nearestDistance, distance); // 保留落在三角邊上的最近交點
    } // 結束三角形邊界檢查
    return { x: center.x + direction.x * nearestDistance, z: center.z + direction.z * nearestDistance }; // 回傳射線與三角形邊界的交點
  } // 結束三角形邊界交點計算
  function createBridgeLayout(startCenter, endCenter) { // 依兩座浮島中心計算橋梁的位置與朝向
    const centerDeltaX = endCenter.x - startCenter.x; // 計算兩座浮島中心的水平距離
    const centerDeltaZ = endCenter.z - startCenter.z; // 計算兩座浮島中心的深度距離
    const centerDistance = Math.hypot(centerDeltaX, centerDeltaZ); // 計算兩座浮島中心的直線距離
    const direction = { x: centerDeltaX / centerDistance, z: centerDeltaZ / centerDistance }; // 建立由起點島指向終點島的單位向量
    const startEdge = getTriangleBoundaryPoint(startCenter, direction, ISLAND_WALK_RADIUS); // 計算起點島的安全通行邊界
    const endEdge = getTriangleBoundaryPoint(endCenter, { x: -direction.x, z: -direction.z }, ISLAND_WALK_RADIUS); // 計算終點島的安全通行邊界
    const inset = 0.18; // 讓橋面稍微深入兩座島以確保通行區域相連
    const start = { x: startEdge.x - direction.x * inset, z: startEdge.z - direction.z * inset }; // 設定橋梁起點並與島面重疊
    const end = { x: endEdge.x + direction.x * inset, z: endEdge.z + direction.z * inset }; // 設定橋梁終點並與島面重疊
    const deltaX = end.x - start.x; // 計算橋面的水平向量
    const deltaZ = end.z - start.z; // 計算橋面的深度向量
    const length = Math.hypot(deltaX, deltaZ); // 計算橋面的實際長度
    return { start: start, end: end, center: { x: (start.x + end.x) / 2, z: (start.z + end.z) / 2 }, direction: { x: deltaX / length, z: deltaZ / length }, length: length, width: BRIDGE_WIDTH }; // 回傳橋梁幾何與行走資料
  } // 結束橋梁布局計算
  function pointInTriangle(x, z, center, radius) { // 判斷座標是否位於指定半徑的等邊三角形內
    const vertices = getTriangleVertices(center, radius); // 取得三角形三個頂點
    let hasNegative = false; // 記錄三條邊是否有負向叉積
    let hasPositive = false; // 記錄三條邊是否有正向叉積
    for (let index = 0; index < vertices.length; index += 1) { // 逐一檢查座標相對三條邊的位置
      const first = vertices[index]; // 取得目前邊的起點
      const second = vertices[(index + 1) % vertices.length]; // 取得目前邊的終點
      const cross = (second.x - first.x) * (z - first.z) - (second.z - first.z) * (x - first.x); // 計算點與邊的二維叉積
      if (cross < 0) hasNegative = true; // 記錄點位於邊的一側
      if (cross > 0) hasPositive = true; // 記錄點位於邊的另一側
    } // 結束三條邊的位置檢查
    return !(hasNegative && hasPositive); // 三條邊同側時座標位於三角形內
  } // 結束三角形範圍判斷
  function isInsideBridge(x, z, bridge) { // 判斷座標是否位於任意方向橋面的矩形範圍
    const offsetX = x - bridge.center.x; // 計算座標相對橋中心的水平距離
    const offsetZ = z - bridge.center.z; // 計算座標相對橋中心的深度距離
    const along = offsetX * bridge.direction.x + offsetZ * bridge.direction.z; // 投影至橋梁長度方向
    const across = Math.abs(offsetX * -bridge.direction.z + offsetZ * bridge.direction.x); // 計算座標與橋梁中心線的橫向距離
    return Math.abs(along) <= bridge.length / 2 && across <= bridge.width / 2; // 確認座標落在橋面長寬範圍內
  } // 結束橋面範圍判斷
  function addPlatform(scene, center, index, stripeTexture, walkableSurfaces) { // 建立三角形浮島平台
    const sideMaterial = new THREE.MeshStandardMaterial({ map: stripeTexture, roughness: 0.88 }); // 建立黃黑斜紋側面材質
    const base = new THREE.Mesh(new THREE.CylinderGeometry(ISLAND_RADIUS, ISLAND_RADIUS, 0.72, 3, 1, false), [sideMaterial, makeMaterial("#d6aa35"), makeMaterial("#705d36")]); // 使用三角柱建立黃黑斜紋側面的浮島基座
    base.position.set(center.x, 0.02, center.z); // 設定基座位置
    base.castShadow = true; // 讓基座投下陰影
    base.receiveShadow = true; // 讓基座接收陰影
    scene.add(base); // 將基座加入場景
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(ISLAND_RADIUS - 0.08, ISLAND_RADIUS - 0.08, 0.18, 3, 1, false), makeMaterial(index === 1 ? "#eadbb8" : "#e5d4ae")); // 建立淺木色三角平台表面
    deck.position.set(center.x, 0.47, center.z); // 將平台表面放在基座上
    deck.castShadow = true; // 讓平台表面投下陰影
    deck.receiveShadow = true; // 讓平台表面接收陰影
    scene.add(deck); // 將平台表面加入場景
    const trim = new THREE.Mesh(new THREE.CylinderGeometry(ISLAND_RADIUS - 0.03, ISLAND_RADIUS - 0.03, 0.08, 3, 1, false), makeMaterial("#fff0c8")); // 建立三角平台上緣飾條
    trim.position.set(center.x, 0.58, center.z); // 設定飾條位置
    trim.castShadow = true; // 讓飾條投下陰影
    scene.add(trim); // 將飾條加入場景
    walkableSurfaces.push(trim); // 將平台表面加入玩家可行走清單
  } // 結束平台建立函式
  function addBridge(scene, layout, walkableSurfaces, obstacles) { // 建立任意方向的連島木橋與黃色欄杆
    const group = new THREE.Group(); // 建立橋梁群組以共用位置與旋轉
    group.position.set(layout.center.x, 0, layout.center.z); // 將橋梁群組放在橋面中心
    group.rotation.y = Math.atan2(-layout.direction.z, layout.direction.x); // 將橋梁局部 X 軸旋轉至連接方向
    const deck = new THREE.Mesh(new THREE.BoxGeometry(layout.length, 0.22, layout.width), makeMaterial("#c89d60")); // 建立木橋橋面
    deck.position.set(0, 0.58, 0); // 設定橋面高度
    deck.castShadow = true; // 讓橋面投下陰影
    deck.receiveShadow = true; // 讓橋面接收陰影
    group.add(deck); // 將橋面加入橋梁群組
    walkableSurfaces.push(deck); // 將橋面加入玩家可行走清單
    [-1, 1].forEach(function (side) { // 在橋的兩側安裝欄杆
      const railZ = side * (layout.width / 2 - 0.09); // 計算欄杆在橋面側邊的位置
      const rail = new THREE.Mesh(new THREE.BoxGeometry(layout.length, 0.12, 0.12), makeMaterial("#efbd38")); // 建立黃色扶手
      rail.position.set(0, 1.42, railZ); // 設定扶手高度與位置
      rail.castShadow = true; // 讓扶手投下陰影
      group.add(rail); // 將扶手加入橋梁群組
      for (let x = -layout.length / 2 + 0.9; x < layout.length / 2 - 0.9; x += 0.72) { // 保留橋口通道並沿橋身排列欄杆柱
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.82, 0.11), makeMaterial("#e9b632")); // 建立黃色欄杆柱
        post.position.set(x, 1.02, railZ); // 設定欄杆柱局部位置
        post.castShadow = true; // 讓欄杆柱投下陰影
        group.add(post); // 將欄杆柱加入橋梁群組
        obstacles.push({ x: layout.center.x + layout.direction.x * x - layout.direction.z * railZ, z: layout.center.z + layout.direction.z * x + layout.direction.x * railZ, radius: 0.14 }); // 將旋轉後的欄杆柱加入玩家碰撞範圍
      } // 結束欄杆柱排列
    }); // 結束橋樑兩側欄杆建立
    for (let x = -layout.length / 2 + 0.2; x < layout.length / 2; x += 0.62) { // 為橋面加入木板接縫
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.012, 2.12), makeMaterial("#9b754c")); // 建立細木板接縫
      seam.position.set(x, 0.7, 0); // 設定接縫高度與局部位置
      group.add(seam); // 將木板接縫加入橋梁群組
    } // 結束木板接縫排列
    scene.add(group); // 將完成的橋梁群組加入場景
  } // 結束橋樑建立函式
  function addTree(scene, x, z, purple, obstacles) { // 建立圓柱樹幹、多面樹冠與碰撞範圍
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.27, 1.35, 7), makeMaterial("#8b5a3c")); // 建立低多邊形圓柱樹幹
    trunk.position.set(x, 1.25, z); // 設定樹幹位置
    trunk.castShadow = true; // 讓樹幹投下陰影
    trunk.receiveShadow = true; // 讓樹幹接收陰影
    scene.add(trunk); // 將樹幹加入場景
    obstacles.push({ x: x, z: z, radius: 0.78 }); // 將樹幹與樹冠加入玩家碰撞範圍
    const palette = purple ? ["#8058a8", "#a379c7", "#684795"] : ["#4c9969", "#63ad76", "#397e5c"]; // 選擇綠色或紫色樹冠
    const crowns = [{ radius: 0.91, y: 2.37, color: palette[0] }, { radius: 0.73, y: 3.13, color: palette[1] }, { radius: 0.55, y: 3.76, color: palette[2] }]; // 設定三顆不同大小樹冠
    crowns.forEach(function (crown, index) { // 逐一建立多面球體樹冠
      const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(crown.radius, 0), makeMaterial(crown.color)); // 建立低多邊形球狀樹冠
      canopy.position.set(x + (index === 1 ? 0.07 : 0), crown.y, z); // 交錯排列樹冠高度
      canopy.rotation.y = index * 0.55; // 旋轉樹冠增添立體感
      canopy.castShadow = true; // 讓樹冠投下陰影
      canopy.receiveShadow = true; // 讓樹冠接收陰影
      scene.add(canopy); // 將樹冠加入場景
    }); // 結束樹冠建立迴圈
  } // 結束樹木建立函式
  function addBench(scene, x, z, obstacles) { // 建立由方塊組成並具碰撞範圍的公園長椅
    obstacles.push({ x: x, z: z, radius: 0.82 }); // 將長椅加入玩家碰撞範圍
    for (let i = 0; i < 4; i += 1) { // 平行排列長椅木條
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 0.2), makeMaterial(i === 3 ? "#9d613d" : "#b8794a")); // 建立椅面或椅背木條
      seat.position.set(x, i < 3 ? 0.95 : 1.34 + (i - 3) * 0.18, z + (i < 3 ? (i - 1) * 0.22 : -0.23)); // 排列椅面與椅背
      seat.castShadow = true; // 讓木條投下陰影
      scene.add(seat); // 將木條加入場景
    } // 結束木條排列
    [-0.62, 0.62].forEach(function (offset) { // 安裝長椅支架
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.67, 0.14), makeMaterial("#59676a")); // 建立金屬椅腳
      leg.position.set(x + offset, 0.67, z); // 設定椅腳位置
      leg.castShadow = true; // 讓椅腳投下陰影
      scene.add(leg); // 將椅腳加入場景
    }); // 結束椅腳建立
  } // 結束長椅建立函式
  function addLamp(scene, x, z, obstacles) { // 建立由圓柱與球體構成並具碰撞範圍的路燈
    obstacles.push({ x: x, z: z, radius: 0.24 }); // 將燈柱加入玩家碰撞範圍
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, 2.5, 7), makeMaterial("#586b70")); // 建立金屬燈柱
    pole.position.set(x, 1.85, z); // 設定燈柱位置
    pole.castShadow = true; // 讓燈柱投下陰影
    scene.add(pole); // 將燈柱加入場景
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.07), makeMaterial("#586b70")); // 建立燈具橫臂
    arm.position.set(x - 0.2, 3.02, z); // 設定橫臂位置
    scene.add(arm); // 將橫臂加入場景
    const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.21, 1), new THREE.MeshStandardMaterial({ color: "#ffe59b", emissive: "#f8c75e", emissiveIntensity: 0.36, roughness: 0.35 })); // 建立暖黃色多面燈罩
    bulb.position.set(x - 0.39, 2.91, z); // 設定燈罩位置
    bulb.castShadow = true; // 讓燈罩投下陰影
    scene.add(bulb); // 將燈罩加入場景
  } // 結束路燈建立函式
  function addShrubs(scene, center, index) { // 加入三角平台內側的低矮裝飾植物
    const positions = [[-2.1, -0.8], [2.1, -0.8], [-2.65, -1.55], [2.65, -1.55]]; // 設定符合三角平台形狀的花叢座標
    positions.forEach(function (position, itemIndex) { // 逐一放置低矮植物
      const shrub = new THREE.Mesh(new THREE.IcosahedronGeometry(0.29 + (itemIndex % 2) * 0.08, 0), makeMaterial((index + itemIndex) % 3 === 0 ? "#8ab76c" : "#719e65")); // 建立多面球狀灌木
      shrub.position.set(center.x + position[0], 0.83, center.z + position[1]); // 設定灌木位置
      shrub.castShadow = true; // 讓灌木投下陰影
      scene.add(shrub); // 將灌木加入場景
    }); // 結束灌木佈置
  } // 結束裝飾植物建立函式
  function createStamps(scene, bridgeLayouts) { // 建立五個數學選擇題集章點
    const locations = [{ id: 1, name: "西島樹蔭", question: "8 + 7 等於多少？", options: ["14", "15", "16", "17"], answer: 1, x: ISLAND_CENTERS[0].x, y: 0.62, z: ISLAND_CENTERS[0].z + 1.25 }, { id: 2, name: "東島花園", question: "6 × 4 等於多少？", options: ["20", "24", "28", "30"], answer: 1, x: ISLAND_CENTERS[1].x, y: 0.62, z: ISLAND_CENTERS[1].z + 1.25 }, { id: 3, name: "北側連島橋", question: "36 ÷ 6 等於多少？", options: ["5", "6", "7", "8"], answer: 1, x: bridgeLayouts[0].center.x, y: 0.69, z: bridgeLayouts[0].center.z }, { id: 4, name: "南島步道", question: "25 − 9 等於多少？", options: ["14", "15", "16", "17"], answer: 2, x: ISLAND_CENTERS[2].x, y: 0.62, z: ISLAND_CENTERS[2].z + 1.25 }, { id: 5, name: "東南木橋", question: "7 × 8 等於多少？", options: ["48", "54", "56", "64"], answer: 2, x: bridgeLayouts[1].center.x, y: 0.69, z: bridgeLayouts[1].center.z }]; // 將題目分布在三座島與兩條橋面上
    return locations.map(function (location) { // 逐一建立地面題目圓圈
      const ringMaterial = new THREE.MeshBasicMaterial({ color: "#f28c38", side: THREE.DoubleSide }); // 建立橘色圓圈材質
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.48, 32), ringMaterial); // 建立空心橘色集章圓圈
      ring.position.set(location.x, location.y + 0.025, location.z); // 將圓圈放在平台或橋面上
      ring.rotation.x = -Math.PI / 2; // 將圓圈轉為水平地面方向
      ring.renderOrder = 2; // 讓圓圈清楚顯示在地面上
      scene.add(ring); // 將集章圓圈加入場景
      return { id: location.id, name: location.name, question: location.question, options: location.options, answer: location.answer, position: new THREE.Vector3(location.x, location.y, location.z), ring: ring, correct: false, firstTryCorrect: false, lastAnswer: null, lastAnswerCorrect: null }; // 回傳題目資料、地點與作答狀態
    }); // 結束集章圓圈建立
  } // 結束集章地點建立函式
  function cylinderBetween(a, b, radius, material, sides) { // 建立連接兩點的圓柱物件
    const start = new THREE.Vector3(a[0], a[1], a[2]); // 建立圓柱起點向量
    const end = new THREE.Vector3(b[0], b[1], b[2]); // 建立圓柱終點向量
    const direction = new THREE.Vector3().subVectors(end, start); // 計算圓柱方向與長度
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), sides || 6), material); // 建立指定長度圓柱
    mesh.position.copy(start).add(end).multiplyScalar(0.5); // 將圓柱置於兩端點中間
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()); // 將圓柱旋轉至兩端點方向
    mesh.castShadow = true; // 讓圓柱投下陰影
    return mesh; // 回傳圓柱物件
  } // 結束兩點圓柱建立函式
  function createCapsule(height, radius, material) { // 使用圓柱與球端組成膠囊模型
    const capsule = new THREE.Group(); // 建立膠囊群組
    const cylinderHeight = Math.max(height - radius * 2, 0.01); // 計算膠囊中段圓柱高度
    const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, cylinderHeight, 8), material); // 建立膠囊中段圓柱
    cylinder.castShadow = true; // 讓膠囊圓柱投下陰影
    cylinder.receiveShadow = true; // 讓膠囊圓柱接收陰影
    capsule.add(cylinder); // 將圓柱加入膠囊
    const capGeometry = new THREE.SphereGeometry(radius, 8, 6); // 建立膠囊兩端的球形幾何
    const capOffset = cylinderHeight / 2; // 計算上下球端的位置
    const topCap = new THREE.Mesh(capGeometry, material); // 建立上方球端
    topCap.position.y = capOffset; // 設定上方球端位置
    topCap.castShadow = true; // 讓上方球端投下陰影
    capsule.add(topCap); // 將上方球端加入膠囊
    const bottomCap = new THREE.Mesh(capGeometry, material); // 建立下方球端
    bottomCap.position.y = -capOffset; // 設定下方球端位置
    bottomCap.castShadow = true; // 讓下方球端投下陰影
    capsule.add(bottomCap); // 將下方球端加入膠囊
    return capsule; // 回傳膠囊群組
  } // 結束膠囊模型建立函式
  function createLimb(parent, x, y, z, upperLength, lowerLength, radius, material, foot) { // 建立具有關節的手臂或腿
    const shoulderOrHip = new THREE.Group(); // 建立肩膀或髖部關節群組
    shoulderOrHip.position.set(x, y, z); // 設定肢體根關節位置
    parent.add(shoulderOrHip); // 將肢體根關節加入角色
    const upperSegment = createCapsule(upperLength, radius, material); // 建立上臂或大腿膠囊
    upperSegment.position.y = -upperLength / 2; // 將上段膠囊置於根關節下方
    shoulderOrHip.add(upperSegment); // 將上段膠囊加入根關節
    const elbowOrKnee = new THREE.Group(); // 建立手肘或膝蓋關節群組
    elbowOrKnee.position.y = -upperLength; // 將下段關節接在上段末端
    shoulderOrHip.add(elbowOrKnee); // 將下段關節加入上段
    const jointBall = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.08, 8, 6), material); // 建立圓潤的肘膝關節
    jointBall.castShadow = true; // 讓肘膝關節投下陰影
    elbowOrKnee.add(jointBall); // 將關節球加入肘膝位置
    const lowerSegment = createCapsule(lowerLength, radius * 0.88, material); // 建立前臂或小腿膠囊
    lowerSegment.position.y = -lowerLength / 2; // 將下段膠囊置於肘膝下方
    elbowOrKnee.add(lowerSegment); // 將下段膠囊加入肘膝關節
    const wristOrAnkle = new THREE.Group(); // 建立手腕或腳踝關節群組
    wristOrAnkle.position.y = -lowerLength; // 將末端關節接在下段末端
    elbowOrKnee.add(wristOrAnkle); // 將末端關節加入下段
    const endBall = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.92, 8, 6), material); // 建立圓潤的手腕或腳踝
    wristOrAnkle.add(endBall); // 將末端關節球加入群組
    const endCapsule = createCapsule(foot ? 0.24 : 0.15, radius * (foot ? 1.02 : 0.82), material); // 建立腳掌或手掌膠囊
    endCapsule.position.set(0, foot ? -0.015 : -0.07, foot ? 0.07 : 0.015); // 設定手掌或腳掌位置
    if (foot) endCapsule.rotation.x = Math.PI / 2; // 將腳掌膠囊轉為向前伸展
    wristOrAnkle.add(endCapsule); // 將手掌或腳掌加入末端關節
    return { root: shoulderOrHip, joint: elbowOrKnee, end: wristOrAnkle }; // 回傳各段關節群組
  } // 結束肢體關節建立函式
  function createCharacter(options) { // 依外觀設定建立可動角色
    const settings = Object.assign({ shirtColor: "#e8785d", hairColor: "#59443c", skinColor: "#e8b28e", pantsColor: "#405d78", hat: false, hatColor: "#d95f4c", backpack: false, pet: false, petColor: "#b88157", seated: false }, options || {}); // 套用角色外觀預設值與自訂值
    const group = new THREE.Group(); // 建立角色根群組
    const skin = makeMaterial(settings.skinColor); // 建立角色膚色材質
    const shirt = makeMaterial(settings.shirtColor); // 建立可設定顏色的上衣材質
    const pants = makeMaterial(settings.pantsColor); // 建立褲子材質
    const hair = makeMaterial(settings.hairColor); // 建立可設定顏色的頭髮材質
    const torso = createCapsule(0.66, 0.22, shirt); // 建立高度為頭部直徑 1.5 倍的膠囊身體
    torso.position.y = 1; // 設定身體中心位置
    if (settings.seated) torso.rotation.x = -0.18; // 讓騎士上身微微前傾
    group.add(torso); // 將身體加入角色
    const head = new THREE.Group(); // 建立頭部與頭髮的關節群組
    head.position.y = 1.55; // 設定頭部中心位置
    const headBall = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), skin); // 使用球體建立直徑 0.44 的頭部
    headBall.castShadow = true; // 讓頭部投下陰影
    head.add(headBall); // 將頭部球體加入頭部群組
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.232, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), hair); // 建立依設定顏色呈現的頭髮
    hairCap.position.y = 0.015; // 將頭髮帽置於頭部上方
    hairCap.castShadow = true; // 讓頭髮投下陰影
    head.add(hairCap); // 將頭髮加入頭部群組
    [-1, 1].forEach(function (side) { // 在臉部兩側建立眼睛
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), makeMaterial("#36434a")); // 建立深色球形眼睛
      eye.position.set(side * 0.075, 0.015, 0.2); // 設定眼睛位置
      head.add(eye); // 將眼睛加入頭部群組
    }); // 結束眼睛建立
    group.add(head); // 將頭部加入角色
    if (settings.hat) { // 依設定決定是否配戴帽子
      const hatMaterial = makeMaterial(settings.hatColor); // 建立可設定顏色的帽子材質
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.045, 12), hatMaterial); // 建立帽沿
      brim.position.y = 0.2; // 將帽沿放在頭頂
      head.add(brim); // 將帽沿加入頭部群組
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 7, 0, Math.PI * 2, 0, Math.PI / 2), hatMaterial); // 建立半球帽冠
      crown.position.y = 0.21; // 將帽冠置於帽沿上方
      crown.castShadow = true; // 讓帽冠投下陰影
      head.add(crown); // 將帽冠加入頭部群組
      hairCap.visible = false; // 戴帽時隱藏帽子覆蓋處的頭髮
    } // 結束帽子設定
    if (settings.backpack) { // 依設定決定是否背背包
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.17), makeMaterial("#647e70")); // 建立方形背包
      bag.position.set(0, 1.02, -0.23); // 將背包放在身體後側
      bag.castShadow = true; // 讓背包投下陰影
      group.add(bag); // 將背包加入角色
      [-1, 1].forEach(function (side) { // 建立背包肩帶
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.4, 0.045), makeMaterial("#8b7555")); // 建立背包肩帶
        strap.position.set(side * 0.15, 1.09, -0.115); // 設定肩帶位置
        group.add(strap); // 將肩帶加入角色
      }); // 結束肩帶建立
    } // 結束背包設定
    const arms = [-1, 1].map(function (side) { // 建立左右手臂及關節
      return createLimb(group, side * 0.23, 1.27, 0, 0.36, 0.3, 0.075, skin, false); // 建立膠囊手臂、手肘與手腕
    }); // 結束手臂建立
    const legs = [-1, 1].map(function (side) { // 建立左右腿部及關節
      return createLimb(group, side * 0.12, 0.69, 0, 0.34, 0.36, 0.09, pants, true); // 建立膠囊腿部、膝蓋與腳踝
    }); // 結束腿部建立
    if (settings.seated) { // 套用騎士的坐姿肢體角度
      arms.forEach(function (arm) { arm.root.rotation.x = -0.68; arm.joint.rotation.x = -0.55; }); // 將手臂前伸至車把
      legs.forEach(function (leg) { leg.root.rotation.x = -0.62; leg.joint.rotation.x = 1.18; }); // 彎曲雙腿以踩踏腳踏車
    } // 結束坐姿設定
    const petLegs = []; // 建立寵物腿部動畫資料
    if (settings.pet) { // 依設定決定是否帶寵物
      const pet = new THREE.Group(); // 建立寵物根群組
      pet.position.set(0.86, 0, 0.42); // 將寵物放在角色身旁
      const petMaterial = makeMaterial(settings.petColor); // 建立寵物外觀材質
      const petBody = createCapsule(0.5, 0.14, petMaterial); // 建立寵物膠囊身體
      petBody.position.set(0, 0.43, 0); // 設定寵物身體位置
      petBody.rotation.x = Math.PI / 2; // 將身體膠囊轉為水平
      pet.add(petBody); // 將身體加入寵物
      const petHead = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), petMaterial); // 建立寵物球形頭部
      petHead.position.set(0, 0.52, 0.26); // 設定寵物頭部位置
      petHead.castShadow = true; // 讓寵物頭部投下陰影
      pet.add(petHead); // 將頭部加入寵物
      const leash = cylinderBetween([0.2, 0.96, 0.03], [0.86, 0.62, 0.39], 0.012, makeMaterial("#d0a855")); // 建立牽繩
      group.add(leash); // 將牽繩加入角色
      [-1, 1].forEach(function (side) { // 建立寵物前後左右四隻腿
        [-1, 1].forEach(function (frontBack) { // 分別建立前腿與後腿
          const leg = createLimb(pet, side * 0.1, 0.32, frontBack * 0.13, 0.17, 0.15, 0.045, petMaterial, false); // 建立寵物膠囊腿與關節
          petLegs.push(leg); // 記錄寵物腿部關節以供動畫更新
        }); // 結束前後腿建立
      }); // 結束左右腿建立
      group.add(pet); // 將寵物加入角色群組
    } // 結束寵物設定
    return { group: group, arms: arms, legs: legs, petLegs: petLegs, seated: settings.seated }; // 回傳角色與可動關節資料
  } // 結束可設定角色建立函式
  function animateCharacter(character, time, walking) { // 擺動角色四肢與寵物步伐
    const stride = Math.sin(time * (walking ? 7 : 8)); // 計算步行或踩踏週期
    character.arms.forEach(function (arm, index) { // 逐一更新手臂關節
      const side = index === 0 ? 1 : -1; // 讓左右手臂反向擺動
      arm.root.rotation.x = character.seated ? -0.68 : stride * 0.42 * side; // 步行時前後擺臂或維持騎車前伸姿勢
      arm.joint.rotation.x = character.seated ? -0.55 : -Math.max(0, stride * side) * 0.2; // 步行時彎曲手肘或維持握把姿勢
    }); // 結束手臂動畫
    character.legs.forEach(function (leg, index) { // 逐一更新腿部關節
      const side = index === 0 ? 1 : -1; // 讓左右腿交替動作
      leg.root.rotation.x = character.seated ? -0.62 + stride * 0.32 * side : -stride * 0.38 * side; // 以前後方向擺動步行腿或騎車踩踏
      leg.joint.rotation.x = character.seated ? 1.18 + Math.sin(time * 8 + index * Math.PI) * 0.22 : Math.max(0, stride * side) * 0.42; // 步行彎曲膝蓋或循環踩踏
    }); // 結束腿部動畫
    character.petLegs.forEach(function (leg, index) { // 逐一更新寵物腿部關節
      leg.root.rotation.x = Math.sin(time * 9 + index * Math.PI) * 0.32; // 讓寵物前後交替踏步
      leg.joint.rotation.x = Math.max(0, Math.sin(time * 9 + index * Math.PI)) * 0.28; // 讓寵物關節隨步伐彎曲
    }); // 結束寵物腿部動畫
  } // 結束角色動畫更新
  function createNameSprite(name) { // 建立顯示玩家暱稱的文字精靈
    const canvas = document.createElement("canvas"); // 建立繪製暱稱的離屏畫布
    canvas.width = 512; // 設定暱稱貼圖寬度
    canvas.height = 128; // 設定暱稱貼圖高度
    const context = canvas.getContext("2d"); // 取得暱稱畫布繪圖環境
    context.fillStyle = "rgba(255,255,255,0.86)"; // 設定暱稱底色
    context.fillRect(20, 18, 472, 92); // 繪製暱稱背景
    context.font = "600 48px 'Segoe UI', 'Noto Sans TC', sans-serif"; // 設定暱稱字型
    context.textAlign = "center"; // 將暱稱文字置中
    context.textBaseline = "middle"; // 將暱稱文字垂直置中
    context.fillStyle = "#35545a"; // 設定暱稱文字顏色
    context.fillText(name || "玩家", 256, 64, 440); // 將暱稱繪製到貼圖
    const texture = new THREE.CanvasTexture(canvas); // 將畫布轉為 Three.js 貼圖
    texture.encoding = THREE.sRGBEncoding; // 設定暱稱貼圖色彩空間
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false })); // 建立永遠面向攝影機的暱稱精靈
    sprite.scale.set(1.7, 0.43, 1); // 設定暱稱精靈大小
    sprite.position.y = 2.08; // 將暱稱放在角色頭頂上方
    sprite.renderOrder = 10; // 讓暱稱顯示在場景物件上方
    return sprite; // 回傳暱稱精靈
  } // 結束暱稱精靈建立函式
  function createPlayer(scene, options) { // 建立玩家可控制的角色
    const settings = Object.assign({ nickname: "玩家", shirtColor: "#e8785d", hairColor: "#59443c", hat: false, hatColor: "#d95f4c", backpack: false, pet: false, petColor: "#b88157" }, options || {}); // 套用玩家設定與預設外觀
    const character = createCharacter(settings); // 依玩家設定建立角色模型
    character.group.position.set(ISLAND_CENTERS[2].x, 0.7, ISLAND_CENTERS[2].z - 0.35); // 將玩家放在南側三角浮島並避開長椅
    character.group.add(createNameSprite(settings.nickname)); // 將玩家暱稱放到角色頭頂
    scene.add(character.group); // 將玩家角色加入場景
    return { group: character.group, character: character, settings: settings, route: [], moving: false, manualMoving: false }; // 回傳玩家模型與移動狀態
  } // 結束玩家角色建立函式
  function disposeCharacter(group) { // 釋放替換角色時使用的 Three.js 資源
    group.traverse(function (object) { // 逐一巡訪角色的模型與材質
      if (object.geometry) object.geometry.dispose(); // 釋放角色幾何資源
      const materials = Array.isArray(object.material) ? object.material : [object.material]; // 統一處理單一或多個材質
      materials.forEach(function (material) { // 逐一處理角色材質
        if (material && material.map) material.map.dispose(); // 釋放暱稱或圖片貼圖
        if (material) material.dispose(); // 釋放材質資源
      }); // 結束材質資源釋放
    }); // 結束角色資源巡訪
  } // 結束角色資源釋放函式
  function isWalkablePosition(x, z) { // 判斷角色中心是否位於三角平台或任一橋面
    const onIsland = ISLAND_CENTERS.some(function (center) { return pointInTriangle(x, z, center, ISLAND_WALK_RADIUS); }); // 檢查三座三角平台的安全通行區
    const onBridge = BRIDGE_LAYOUTS.some(function (bridge) { return isInsideBridge(x, z, bridge); }); // 檢查三條任意方向橋面的通行範圍
    return onIsland || onBridge; // 只允許站在平台或橋面上
  } // 結束可行走範圍判斷
  function canOccupyPosition(x, z, obstacles) { // 判斷玩家移動位置是否沒有碰撞
    if (!isWalkablePosition(x, z)) return false; // 阻止玩家走出平台或橋面
    return obstacles.every(function (obstacle) { // 檢查所有樹木與設施的碰撞圓
      const dx = x - obstacle.x; // 計算玩家與障礙物的水平距離
      const dz = z - obstacle.z; // 計算玩家與障礙物的深度距離
      const clearance = obstacle.radius + 0.28; // 加入玩家碰撞半徑
      return dx * dx + dz * dz >= clearance * clearance; // 確認玩家沒有進入障礙物
    }); // 結束障礙物碰撞檢查
  } // 結束移動位置碰撞判斷
  function findWalkableRoute(start, destination, obstacles) { // 使用格狀搜尋規劃避開障礙物的可行走路線
    const step = 0.2; // 設定較細的路線格點以銜接三角平台與橋面
    const minX = -11.4; // 設定搜尋範圍的最左側座標
    const minZ = -11.4; // 設定搜尋範圍的最下側座標
    const columns = 115; // 設定搜尋格點的水平數量
    const rows = 100; // 設定搜尋格點的深度數量
    const total = columns * rows; // 計算全部格點數量
    const walkable = new Uint8Array(total); // 保存每個格點是否可通行
    for (let row = 0; row < rows; row += 1) { // 逐列建立格點通行資料
      for (let column = 0; column < columns; column += 1) { // 逐欄建立格點通行資料
        const index = row * columns + column; // 計算格點在陣列中的索引
        walkable[index] = canOccupyPosition(minX + column * step, minZ + row * step, obstacles) ? 1 : 0; // 記錄該位置是否安全
      } // 結束單列格點建立
    } // 結束格點通行資料建立
    function nearestNode(position) { // 找出最接近指定座標的可行走格點
      let nearest = -1; // 保存最近格點索引
      let nearestDistance = Infinity; // 保存最近格點距離平方
      for (let index = 0; index < total; index += 1) { // 搜尋所有格點
        if (!walkable[index]) continue; // 略過平台外或障礙物內的格點
        const x = minX + (index % columns) * step; // 計算格點水平座標
        const z = minZ + Math.floor(index / columns) * step; // 計算格點深度座標
        const distance = (x - position.x) * (x - position.x) + (z - position.z) * (z - position.z); // 計算格點與指定位置的距離平方
        if (distance < nearestDistance) { nearest = index; nearestDistance = distance; } // 更新最近的可行走格點
      } // 結束最近格點搜尋
      return nearest; // 回傳最近格點索引
    } // 結束最近格點搜尋函式
    const startNode = nearestNode(start); // 找出玩家目前位置對應的格點
    const destinationNode = nearestNode(destination); // 找出目的地對應的格點
    if (startNode < 0 || destinationNode < 0) return []; // 找不到可行走格點時回傳空路線
    const parent = new Int32Array(total); // 保存格點搜尋的前一個節點
    parent.fill(-2); // 將尚未搜尋的格點標記為未拜訪
    const queue = new Int32Array(total); // 建立廣度優先搜尋佇列
    let queueStart = 0; // 記錄佇列讀取位置
    let queueEnd = 0; // 記錄佇列寫入位置
    queue[queueEnd] = startNode; // 將起點放入搜尋佇列
    queueEnd += 1; // 前移佇列寫入位置
    parent[startNode] = -1; // 標記起點沒有前一節點
    const directions = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]; // 設定水平、垂直與斜向搜尋方向
    while (queueStart < queueEnd && parent[destinationNode] === -2) { // 搜尋直到抵達目的地或沒有可用格點
      const current = queue[queueStart]; // 取出目前搜尋格點
      queueStart += 1; // 前移佇列讀取位置
      const currentColumn = current % columns; // 取得目前格點欄位
      const currentRow = Math.floor(current / columns); // 取得目前格點列位
      directions.forEach(function (direction) { // 檢查周圍八個方向
        const nextColumn = currentColumn + direction[0]; // 計算下一格欄位
        const nextRow = currentRow + direction[1]; // 計算下一格列位
        if (nextColumn < 0 || nextColumn >= columns || nextRow < 0 || nextRow >= rows) return; // 略過搜尋範圍以外的位置
        const next = nextRow * columns + nextColumn; // 計算下一格索引
        if (!walkable[next] || parent[next] !== -2) return; // 略過障礙格點或已拜訪格點
        if (direction[0] !== 0 && direction[1] !== 0) { // 檢查斜向移動是否會切過障礙角落
          const horizontal = currentRow * columns + nextColumn; // 取得斜向移動旁的水平格點
          const vertical = nextRow * columns + currentColumn; // 取得斜向移動旁的垂直格點
          if (!walkable[horizontal] || !walkable[vertical]) return; // 禁止穿過相鄰障礙物角落
        } // 結束斜向角落檢查
        parent[next] = current; // 記錄下一格的來源位置
        queue[queueEnd] = next; // 將下一格加入搜尋佇列
        queueEnd += 1; // 前移佇列寫入位置
      }); // 結束周圍格點搜尋
    } // 結束廣度優先搜尋
    if (parent[destinationNode] === -2) return []; // 目的地與起點沒有連通路線時回傳空路線
    const gridRoute = []; // 保存由目的地回溯的格點路線
    for (let current = destinationNode; current !== -1; current = parent[current]) gridRoute.push(current); // 從目的地逐格回溯至起點
    gridRoute.reverse(); // 將回溯路線反轉為前進順序
    const points = [start.clone()]; // 建立包含玩家位置的完整路線點
    gridRoute.forEach(function (index) { points.push(new THREE.Vector3(minX + (index % columns) * step, surfaceHeightAt(minX + (index % columns) * step, minZ + Math.floor(index / columns) * step) + 0.08, minZ + Math.floor(index / columns) * step)); }); // 將格點轉成場景座標並補上平台高度
    points.push(destination.clone()); // 將精確目的地加入路線末端
    function segmentIsClear(from, to) { // 檢查兩個路線點之間是否沒有碰撞
      const distance = Math.hypot(to.x - from.x, to.z - from.z); // 計算路線段長度
      const samples = Math.ceil(distance / 0.12); // 依短距離分割路線段進行碰撞檢查
      for (let sample = 1; sample <= samples; sample += 1) { // 逐點檢查路線段
        const ratio = sample / samples; // 計算檢查點在路線段上的比例
        if (!canOccupyPosition(from.x + (to.x - from.x) * ratio, from.z + (to.z - from.z) * ratio, obstacles)) return false; // 遇到障礙物或平台外時拒絕直線路徑
      } // 結束路線段檢查
      return true; // 確認路線段可直接通過
    } // 結束路線段碰撞檢查函式
    const route = []; // 保存經過視線簡化的最終路線
    let anchor = 0; // 記錄目前路線簡化的起點
    while (anchor < points.length - 1) { // 逐段尋找最遠可直行的路線點
      let next = points.length - 1; // 先嘗試直接前往最終目的地
      while (next > anchor + 1 && !segmentIsClear(points[anchor], points[next])) next -= 1; // 遇到障礙物時逐步改用較近路線點
      route.push(points[next]); // 加入最遠且安全的下一個路線點
      anchor = next; // 將下一個路線點作為後續搜尋起點
    } // 結束路線視線簡化
    return route; // 回傳安全且精簡的目的地路線
  } // 結束可行走路線規劃
  function movePlayerWithSlide(player, dx, dz, obstacles) { // 移動玩家並沿碰撞物邊緣滑動
    const startX = player.group.position.x; // 記錄移動前的水平位置
    const startZ = player.group.position.z; // 記錄移動前的深度位置
    let targetX = startX + dx; // 計算本次移動的水平目標
    let targetZ = startZ + dz; // 計算本次移動的深度目標
    if (!canOccupyPosition(targetX, targetZ, obstacles)) { // 判斷完整移動是否被平台邊界或障礙物阻擋
      const canMoveX = canOccupyPosition(targetX, startZ, obstacles); // 測試僅沿水平軸移動是否可行
      const canMoveZ = canOccupyPosition(startX, targetZ, obstacles); // 測試僅沿深度軸移動是否可行
      if (canMoveX && canMoveZ) { // 當兩個軸都可移動時選擇前進距離較大的方向
        if (Math.abs(dx) >= Math.abs(dz)) targetZ = startZ; else targetX = startX; // 沿障礙物邊緣滑向較長的移動分量
      } else if (canMoveX) { targetZ = startZ; } // 只允許水平移動時沿邊滑動
      else if (canMoveZ) { targetX = startX; } // 只允許深度移動時沿邊滑動
      else { return { x: 0, z: 0 }; } // 兩個方向皆受阻時停在原地
    } // 結束碰撞滑動處理
    player.group.position.x = targetX; // 更新玩家水平位置
    player.group.position.z = targetZ; // 更新玩家深度位置
    const movedX = targetX - startX; // 計算實際水平移動距離
    const movedZ = targetZ - startZ; // 計算實際深度移動距離
    if (Math.abs(movedX) + Math.abs(movedZ) > 0.0001) player.group.rotation.y = Math.atan2(movedX, movedZ); // 讓角色面向實際行進方向
    return { x: movedX, z: movedZ }; // 回傳碰撞滑動後實際移動量
  } // 結束玩家碰撞滑動移動
  function surfaceHeightAt(x, z) { // 取得平台或橋面的行走高度
    if (BRIDGE_LAYOUTS.some(function (bridge) { return isInsideBridge(x, z, bridge); })) return 0.69; // 座標位於任一斜向橋面時回傳橋面高度
    return 0.62; // 回傳平台表面高度
  } // 結束行走高度計算
  function updatePlayer(player, delta, time, obstacles) { // 更新玩家前往點擊位置的移動
    if (player.manualMoving) return; // 方向鍵接管時保留玩家即時移動動畫
    if (!player.moving || player.route.length === 0) { // 判斷玩家目前是否正在移動
      player.character.arms.forEach(function (arm) { arm.root.rotation.x = 0; arm.joint.rotation.x = 0; }); // 讓停止移動的手臂回到自然姿勢
      player.character.legs.forEach(function (leg) { leg.root.rotation.x = 0; leg.joint.rotation.x = 0; }); // 讓停止移動的腿部回到自然姿勢
      player.character.petLegs.forEach(function (leg) { leg.root.rotation.x = 0; leg.joint.rotation.x = 0; }); // 讓停止移動的寵物回到站立姿勢
      return; // 結束本影格的玩家更新
    } // 結束玩家靜止判斷
    const destination = player.route[0]; // 取得目前路線的下一個目的地
    const dx = destination.x - player.group.position.x; // 計算前往目的地的水平距離
    const dz = destination.z - player.group.position.z; // 計算前往目的地的深度距離
    const distance = Math.sqrt(dx * dx + dz * dz); // 計算角色到目的地的距離
    if (distance < 0.08) { // 判斷是否抵達目前路線節點
      player.group.position.copy(destination); // 將玩家精確放在路線節點
      player.route.shift(); // 移除已抵達的路線節點
      if (player.route.length === 0) player.moving = false; // 抵達最後目的地時停止移動
      return; // 結束本影格的路線節點處理
    } // 結束路線節點抵達判斷
    const step = Math.min(2.8 * delta, distance); // 依固定速度計算本影格移動距離
    const fraction = step / distance; // 計算本影格位置插值比例
    const movement = movePlayerWithSlide(player, dx * fraction, dz * fraction, obstacles); // 使用碰撞滑動移動玩家
    if (Math.abs(movement.x) + Math.abs(movement.z) > 0.0001) { // 判斷玩家是否實際移動
      player.group.position.y += (destination.y - player.group.position.y) * fraction; // 平順調整平台與橋面的高度差
      animateCharacter(player.character, time, true); // 擺動玩家手腳與寵物步伐
    } // 結束實際移動判斷
  } // 結束玩家移動更新函式
  function updateQuizArrival(player, stamps, activeQuiz) { // 判斷玩家是否抵達尚未答對的題目地點
    if (activeQuiz) return activeQuiz; // 已有題目開啟時維持目前題目
    const nearbyStamp = stamps.find(function (stamp) { // 尋找玩家所在圓圈中的未完成題目
      if (stamp.correct) return false; // 略過已答對的地點
      const dx = player.group.position.x - stamp.position.x; // 計算玩家與題目的水平距離
      const dz = player.group.position.z - stamp.position.z; // 計算玩家與題目的深度距離
      return Math.sqrt(dx * dx + dz * dz) <= 0.58; // 判斷玩家是否進入題目圓圈
    }); // 結束題目地點搜尋
    return nearbyStamp || null; // 回傳需要作答的題目或空值
  } // 結束題目抵達判斷
  function createWalker(scene, options, bridge) { // 建立會沿著北側連島橋往返的可設定步行者
    const character = createCharacter(options); // 依外觀設定建立步行角色
    scene.add(character.group); // 將步行者與寵物加入場景
    return { group: character.group, character: character, start: [bridge.start.x, 0, bridge.start.z], end: [bridge.end.x, 0, bridge.end.z], heightOffset: 0, duration: 16, offset: 0.15, bob: true, walking: true }; // 回傳步行角色與橋面路線資料
  } // 結束行人建立函式
  function createCyclist(scene, options, bridge) { // 建立沿東南連島橋移動的低多邊形腳踏車與騎士
    const group = new THREE.Group(); // 建立腳踏車根物件
    const frameMaterial = makeMaterial("#416b79", 0.55); // 建立藍綠色車架材質
    const rubberMaterial = makeMaterial("#34434a", 0.8); // 建立深灰輪胎材質
    const metalMaterial = makeMaterial("#aeb6ae", 0.5); // 建立銀色零件材質
    const wheelGeometry = new THREE.TorusGeometry(0.39, 0.055, 6, 12); // 建立低多邊形車輪
    const rearWheel = new THREE.Mesh(wheelGeometry, rubberMaterial); // 建立後輪
    rearWheel.position.set(-0.61, 0.43, 0); // 設定後輪位置
    rearWheel.rotation.y = Math.PI / 2; // 將車輪平面轉為側向
    rearWheel.castShadow = true; // 讓後輪投下陰影
    group.add(rearWheel); // 將後輪加入腳踏車
    const frontWheel = new THREE.Mesh(wheelGeometry, rubberMaterial); // 建立前輪
    frontWheel.position.set(0.61, 0.43, 0); // 設定前輪位置
    frontWheel.rotation.y = Math.PI / 2; // 將車輪平面轉為側向
    frontWheel.castShadow = true; // 讓前輪投下陰影
    group.add(frontWheel); // 將前輪加入腳踏車
    group.add(cylinderBetween([-0.61, 0.43, 0], [-0.12, 0.43, 0], 0.035, frameMaterial)); // 建立車架下管
    group.add(cylinderBetween([-0.12, 0.43, 0], [0.24, 0.43, 0], 0.035, frameMaterial)); // 建立車架下方連桿
    group.add(cylinderBetween([-0.61, 0.43, 0], [-0.24, 0.82, 0], 0.035, frameMaterial)); // 建立車架後上管
    group.add(cylinderBetween([-0.24, 0.82, 0], [0.24, 0.43, 0], 0.035, frameMaterial)); // 建立車架前上管
    group.add(cylinderBetween([-0.24, 0.82, 0], [-0.12, 0.43, 0], 0.035, frameMaterial)); // 建立車架座管
    group.add(cylinderBetween([0.24, 0.43, 0], [0.61, 0.43, 0], 0.035, metalMaterial)); // 建立前叉
    group.add(cylinderBetween([-0.24, 0.88, 0], [-0.03, 0.88, 0], 0.055, makeMaterial("#77543b"))); // 建立座墊
    group.add(cylinderBetween([0.61, 0.43, 0], [0.67, 0.95, 0], 0.035, metalMaterial)); // 建立車把立管
    group.add(cylinderBetween([0.51, 0.95, 0], [0.83, 0.95, 0], 0.035, metalMaterial)); // 建立車把
    const rider = createCharacter(Object.assign({}, options || {}, { seated: true })); // 依外觀設定建立坐姿騎士
    rider.group.position.set(-0.08, 0.17, 0); // 將騎士安置在腳踏車座墊上方
    rider.group.rotation.y = Math.PI / 2; // 讓騎士面向腳踏車前進方向
    group.add(rider.group); // 將騎士放上腳踏車
    scene.add(group); // 將腳踏車與騎士加入場景
    return { group: group, character: rider, start: [bridge.start.x, 0, bridge.start.z], end: [bridge.end.x, 0, bridge.end.z], heightOffset: -0.04, duration: 13, offset: 0.56, bob: false, walking: false }; // 回傳騎士角色與斜向橋面路線資料
  } // 結束腳踏車與騎士建立函式
  function updateMover(mover, time) { // 依路線進度更新行人或騎士位置
    const phase = ((time / mover.duration) + mover.offset) % 1; // 計算往返路線週期
    const progress = phase < 0.5 ? phase * 2 : (1 - phase) * 2; // 讓角色在兩端點之間折返
    const direction = phase < 0.5 ? 1 : -1; // 依往返週期判斷目前行進方向
    const x = mover.start[0] + (mover.end[0] - mover.start[0]) * progress; // 插值計算角色水平位置
    const z = mover.start[2] + (mover.end[2] - mover.start[2]) * progress; // 插值計算角色深度位置
    const directionX = (mover.end[0] - mover.start[0]) * direction; // 計算目前行進方向的水平分量
    const directionZ = (mover.end[2] - mover.start[2]) * direction; // 計算目前行進方向的深度分量
    mover.group.position.set(x, surfaceHeightAt(x, z) + mover.heightOffset + (mover.bob ? Math.abs(Math.sin(time * 8)) * 0.035 : 0), z); // 插值移動並依島面或橋面調整高度
    mover.group.rotation.y = mover.walking ? Math.atan2(directionX, directionZ) : Math.atan2(-directionZ, directionX); // 讓行人或腳踏車朝向斜向路線
    animateCharacter(mover.character, time + mover.offset * 10, mover.walking); // 更新手腳關節與寵物步伐
  } // 結束角色移動更新
  function create(container, characterOptions) { // 建立可供 p5.js 操控並可設定角色外觀的場景
    const world = createScene(characterOptions); // 依角色設定建立場景與物件
    let player = createPlayer(world.scene, characterOptions && characterOptions.player); // 建立玩家操控的角色
    const remotePlayers = new Map(); // 保存其他連線玩家的 3D 角色
    const remoteStyles = new Map(); // 保存其他玩家透過多人訊息同步的外觀
    const remotePalettes = [{ shirtColor: "#e8785d", hairColor: "#59443c" }, { shirtColor: "#5b9c75", hairColor: "#342820" }, { shirtColor: "#e4a941", hairColor: "#3d302a" }, { shirtColor: "#7793c2", hairColor: "#534037" }]; // 依伺服器角色編號提供遠端角色預設配色
    let activeQuiz = null; // 保存目前等待作答或顯示結果的題目
    const desiredCameraTarget = new THREE.Vector3(); // 保存攝影機平滑跟隨的目標位置
    let viewSize = 1; // 設定初始視野縮放比例
    let elapsed = 0; // 記錄累積動畫時間
    let azimuth = Math.atan2(0.61, 0.78); // 設定初始攝影機水平旋轉角度
    let elevation = THREE.MathUtils.degToRad(40); // 設定初始攝影機俯視角度
    let dragging = false; // 記錄是否正在拖曳旋轉攝影機
    let pointerMoved = false; // 記錄左鍵操作是否移動超過點擊容差
    let lastPointerX = 0; // 記錄上一次滑鼠水平位置
    let lastPointerY = 0; // 記錄上一次滑鼠垂直位置
    let pointerDownX = 0; // 記錄左鍵按下時的水平位置
    let pointerDownY = 0; // 記錄左鍵按下時的垂直位置
    const raycaster = new THREE.Raycaster(); // 建立點擊位置的場景射線
    const pointerPosition = new THREE.Vector2(); // 建立滑鼠畫面座標
    const minElevation = THREE.MathUtils.degToRad(15); // 設定俯視角度下限
    const maxElevation = THREE.MathUtils.degToRad(50); // 設定俯視角度上限
    function updateCamera() { // 更新斜俯視攝影機
      const distance = 31 * viewSize; // 以 viewSize 控制攝影機距離
      const horizontalDistance = distance * Math.cos(elevation); // 依俯視角度計算水平攝影機距離
      world.camera.position.set(horizontalDistance * Math.sin(azimuth), distance * Math.sin(elevation), horizontalDistance * Math.cos(azimuth)); // 設定攝影機環繞中心的位置
      world.camera.lookAt(world.target); // 讓攝影機注視平台中心
      world.camera.updateProjectionMatrix(); // 更新透視投影矩陣
    } // 結束攝影機更新
    function getStampMarkers() { // 取得集章標籤在畫面上的位置
      world.camera.updateMatrixWorld(); // 更新攝影機世界矩陣供座標投影使用
      const bounds = world.renderer.domElement.getBoundingClientRect(); // 取得 3D 畫布的畫面範圍
      return world.stamps.map(function (stamp) { // 將每個集章地點投影到畫面座標
        const labelPosition = stamp.position.clone(); // 複製集章地點座標作為標籤定位基準
        labelPosition.y += 1.45; // 將標籤放在地面圓圈上方
        const label = labelPosition.project(world.camera); // 計算標籤的透視投影座標
        const ground = stamp.position.clone(); // 複製地面圓圈座標
        ground.y += 0.06; // 將地面標示稍微抬高避免深度重疊
        const projectedGround = ground.project(world.camera); // 計算地面圓圈的畫面座標
        const labelX = THREE.MathUtils.clamp(bounds.left + (label.x + 1) * bounds.width / 2, bounds.left + 62, bounds.right - 62); // 將標籤水平限制在畫布可見範圍
        const labelY = bounds.top + (1 - label.y) * bounds.height / 2; // 計算標籤垂直畫面座標
        return { id: stamp.id, name: stamp.name, position: stamp.position, collected: stamp.correct, correct: stamp.correct, wrong: stamp.lastAnswerCorrect === false, x: labelX, y: labelY, groundX: bounds.left + (projectedGround.x + 1) * bounds.width / 2, groundY: bounds.top + (1 - projectedGround.y) * bounds.height / 2, visible: label.z >= -1 && label.z <= 1 && labelY >= bounds.top + 17 && labelY <= bounds.bottom - 17 }; // 回傳標籤狀態、地面位置與顯示範圍
      }); // 結束標籤座標投影
    } // 結束集章標籤位置計算
    function getStampStatus() { // 取得答題進度與目前數學題目
      const count = world.stamps.filter(function (stamp) { return stamp.correct; }).length; // 計算答對的題目數量
      const firstTryCorrectCount = world.stamps.filter(function (stamp) { return stamp.firstTryCorrect; }).length; // 計算第一次就答對的題目數量
      const progress = world.stamps.map(function (stamp) { return stamp.correct ? "correct" : stamp.lastAnswerCorrect === false ? "wrong" : "pending"; }); // 整理每題的答對、答錯或未作答狀態
      const quiz = activeQuiz ? { id: activeQuiz.id, name: activeQuiz.name, question: activeQuiz.question, options: activeQuiz.options, correct: activeQuiz.correct, lastAnswer: activeQuiz.lastAnswer, lastAnswerCorrect: activeQuiz.lastAnswerCorrect, answer: activeQuiz.answer } : null; // 複製目前題目資料供介面顯示
      return { count: count, firstTryCorrectCount: firstTryCorrectCount, total: world.stamps.length, complete: count === world.stamps.length, progress: progress, activeQuiz: quiz }; // 回傳答題進度與目前題目
    } // 結束答題進度查詢
    function createRemotePlayer(remote) { // 依伺服器資料建立其他玩家角色
      const palette = remotePalettes[Math.abs(Number.isInteger(remote.look) ? remote.look : 0) % remotePalettes.length]; // 依伺服器角色編號選擇預設配色
      const settings = Object.assign({}, palette, remoteStyles.get(String(remote.id)) || {}, { nickname: remote.name || "玩家" }); // 合併預設配色、自訂外觀與伺服器暱稱
      const character = createCharacter(settings); // 建立其他玩家的低多邊形角色
      character.group.add(createNameSprite(settings.nickname)); // 在遠端角色頭頂顯示暱稱
      character.group.position.set(remote.x, surfaceHeightAt(remote.x, remote.z) + 0.08, remote.z); // 將遠端角色放在同步座標與平台高度
      character.group.rotation.y = Number.isFinite(remote.r) ? remote.r : 0; // 套用伺服器同步的面向角度
      world.scene.add(character.group); // 將遠端角色加入場景
      return { id: String(remote.id), name: settings.nickname, state: remote, character: character, group: character.group, target: character.group.position.clone(), targetRotation: character.group.rotation.y, wasMoving: false }; // 保存遠端角色模型與平滑移動狀態
    } // 結束遠端角色建立
    function replaceRemotePlayer(entity) { // 依更新後的外觀或暱稱重建遠端角色
      const position = entity.group.position.clone(); // 保存角色目前的畫面位置
      world.scene.remove(entity.group); // 將舊外觀從場景移除
      disposeCharacter(entity.group); // 釋放舊外觀的 Three.js 資源
      const replacement = createRemotePlayer(entity.state); // 依最新玩家資料建立角色
      replacement.group.position.copy(position); // 保留角色目前位置避免跳動
      replacement.target.copy(entity.target); // 保留伺服器同步的移動目標
      remotePlayers.set(entity.id, replacement); // 更新遠端角色索引
    } // 結束遠端角色重建
    function setRemotePlayers(players) { // 依伺服器清單更新所有遠端玩家
      const activeIds = new Set(); // 記錄本次仍在線上的玩家編號
      (Array.isArray(players) ? players : []).forEach(function (remote) { // 逐一處理伺服器回報的玩家
        if (!remote || remote.me || remote.id === undefined || !Number.isFinite(remote.x) || !Number.isFinite(remote.z)) return; // 略過自己、無效玩家或非數值座標
        const id = String(remote.id); // 統一將玩家編號轉為字串
        activeIds.add(id); // 記錄目前在線玩家編號
        let entity = remotePlayers.get(id); // 取得已建立的玩家模型
        if (!entity) { entity = createRemotePlayer(remote); remotePlayers.set(id, entity); } // 初次出現時建立玩家模型
        const name = remote.name || "玩家"; // 取得玩家暱稱或預設名稱
        if (entity.name !== name) { entity.state = remote; entity.name = name; replaceRemotePlayer(entity); entity = remotePlayers.get(id); } // 暱稱更新時同步更換頭頂標籤
        entity.state = remote; // 保存最新玩家資料
        entity.target.set(remote.x, surfaceHeightAt(remote.x, remote.z) + 0.08, remote.z); // 更新遠端角色平滑移動目標
        entity.targetRotation = Number.isFinite(remote.r) ? remote.r : 0; // 更新遠端角色面向角度
      }); // 結束遠端玩家清單更新
      Array.from(remotePlayers.entries()).forEach(function (entry) { // 清除已離線的玩家模型
        if (activeIds.has(entry[0])) return; // 保留仍在線上的玩家
        world.scene.remove(entry[1].group); // 將離線玩家從場景移除
        disposeCharacter(entry[1].group); // 釋放離線玩家的模型資源
        remotePlayers.delete(entry[0]); // 從遠端玩家索引移除
      }); // 結束離線玩家清除
    } // 結束遠端玩家清單更新
    function setRemotePlayerStyle(id, style) { // 接收並套用其他玩家同步的外觀
      if (id === undefined || id === null || !style || typeof style !== "object") return; // 忽略無效玩家編號或外觀資料
      const key = String(id); // 統一將玩家編號轉為字串
      remoteStyles.set(key, style); // 保存該玩家外觀以供之後建立模型
      const entity = remotePlayers.get(key); // 取得已建立的遠端角色
      if (!entity) return; // 玩家模型尚未建立時保留外觀等待清單更新
      replaceRemotePlayer(entity); // 立即重建角色以套用新外觀
    } // 結束遠端玩家外觀更新
    function updateRemotePlayers(delta) { // 平滑移動並動畫遠端玩家角色
      const smoothing = 1 - Math.exp(-12 * delta); // 計算與影格率無關的平滑係數
      remotePlayers.forEach(function (entity) { // 逐一更新遠端玩家模型
        const moving = entity.group.position.distanceTo(entity.target) > 0.025; // 判斷玩家是否正在移動
        entity.group.position.lerp(entity.target, smoothing); // 平滑插值遠端玩家位置
        entity.group.rotation.y = entity.targetRotation; // 更新遠端玩家面向
        if (moving) animateCharacter(entity.character, elapsed, true); // 移動時擺動遠端角色四肢
        else if (entity.wasMoving) { entity.character.arms.concat(entity.character.legs, entity.character.petLegs).forEach(function (limb) { limb.root.rotation.x = 0; limb.joint.rotation.x = 0; }); } // 停止移動時讓四肢回到自然姿勢
        entity.wasMoving = moving; // 記錄目前移動狀態以重設停止動畫
      }); // 結束遠端玩家更新
    } // 結束遠端角色動畫更新
    function answerQuestion(optionIndex) { // 判斷玩家選擇的答案並更新題目圓圈
      if (!activeQuiz || activeQuiz.correct || !Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= activeQuiz.options.length) return false; // 忽略未開啟題目、已答對題目或無效選項
      const firstAttempt = activeQuiz.lastAnswer === null; // 記錄本題是否為第一次作答
      activeQuiz.lastAnswer = optionIndex; // 記錄玩家最後選擇的選項
      activeQuiz.lastAnswerCorrect = optionIndex === activeQuiz.answer; // 判斷選項是否正確
      if (!activeQuiz.lastAnswerCorrect) return true; // 答錯時保留空心圓圈並讓玩家重試
      activeQuiz.correct = true; // 記錄目前題目已答對
      activeQuiz.firstTryCorrect = firstAttempt; // 記錄本題是否第一次就答對
      activeQuiz.ring.geometry.dispose(); // 釋放原本空心圓圈幾何
      activeQuiz.ring.geometry = new THREE.CircleGeometry(0.42, 32); // 將空心圓圈改為實心橘色圓
      activeQuiz.ring.material.color.set("#f28c38"); // 將完成標記保持為橘色
      activeQuiz.ring.material.needsUpdate = true; // 更新完成圓圈材質
      return true; // 回報答案已處理
    } // 結束答案判斷
    function dismissQuiz() { // 關閉已答對題目的結果面板
      if (activeQuiz && activeQuiz.correct) activeQuiz = null; // 僅允許在答對後關閉題目
    } // 結束題目面板關閉
    function routePlayerTo(point) { // 規劃玩家前往指定集章或地面位置
      const target = point.clone(); // 複製目的地以避免修改場景座標
      target.y += 0.08; // 將角色腳底放在平台或橋面上
      if (!canOccupyPosition(target.x, target.z, world.obstacles)) { // 點擊位置位於樹木或設施內時尋找鄰近空地
        let safePoint = null; // 保存最近可通行的替代位置
        for (let radius = 0.35; radius <= 1.75 && !safePoint; radius += 0.2) { // 由近到遠搜尋安全位置
          for (let step = 0; step < 16; step += 1) { // 從多個方向檢查替代位置
            const angle = (step / 16) * Math.PI * 2; // 計算搜尋方向角度
            const candidateX = target.x + Math.cos(angle) * radius; // 計算替代位置的水平座標
            const candidateZ = target.z + Math.sin(angle) * radius; // 計算替代位置的深度座標
            if (canOccupyPosition(candidateX, candidateZ, world.obstacles)) { safePoint = new THREE.Vector3(candidateX, surfaceHeightAt(candidateX, candidateZ) + 0.08, candidateZ); break; } // 找到第一個可通行位置
          } // 結束單一半徑搜尋
        } // 結束安全位置搜尋
        if (!safePoint) return; // 周圍沒有可通行位置時取消移動
        target.copy(safePoint); // 將目的地改為最近的安全位置
      } // 結束障礙物目的地修正
      player.manualMoving = false; // 切換回滑鼠點擊路徑控制
      player.route = findWalkableRoute(player.group.position, target, world.obstacles); // 搜尋避開樹木、建築與欄杆的可行走路線
      if (player.route.length === 0) return; // 找不到安全路線時保留玩家位置並取消移動
      player.moving = true; // 開始前往新目的地
    } // 結束玩家路線規劃
    function setPlayerDestination(event) { // 將玩家目的地設定為點擊的平台或橋面
      const clickedStamp = getStampMarkers().find(function (marker) { return marker.visible && Math.abs(event.clientX - marker.x) <= 60 && Math.abs(event.clientY - marker.y) <= 17; }); // 判斷是否點擊集章白色標籤
      if (clickedStamp) { routePlayerTo(clickedStamp.position); return; } // 點擊標籤時讓玩家前往對應集章點
      const bounds = world.renderer.domElement.getBoundingClientRect(); // 取得 3D 畫布在頁面中的範圍
      pointerPosition.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1; // 將滑鼠水平位置轉為射線座標
      pointerPosition.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1; // 將滑鼠垂直位置轉為射線座標
      raycaster.setFromCamera(pointerPosition, world.camera); // 由攝影機建立滑鼠點擊射線
      const hits = raycaster.intersectObjects(world.walkableSurfaces, false); // 僅偵測平台與橋面
      if (hits.length === 0) return; // 點到水面或場景外時不移動角色
      routePlayerTo(hits[0].point); // 將玩家送往點擊的可行走表面
    } // 結束玩家目的地設定
    function setPlayerSettings(settings) { // 更新玩家暱稱與外觀設定
      const currentPosition = player.group.position.clone(); // 保留玩家目前所在位置
      const nextSettings = Object.assign({}, player.settings, settings || {}); // 合併新的玩家設定
      world.scene.remove(player.group); // 從場景移除舊的玩家模型
      disposeCharacter(player.group); // 釋放舊角色的幾何與材質
      player = createPlayer(world.scene, nextSettings); // 依最新設定重建玩家角色
      player.group.position.copy(currentPosition); // 將玩家放回原本所在位置
    } // 結束玩家設定更新
    function movePlayerByInput(horizontal, forward, delta) { // 依攝影機斜視角換算方向鍵移動
      if (horizontal === 0 && forward === 0) { player.manualMoving = false; return false; } // 放開方向鍵時恢復自動路徑控制
      const inputLength = Math.sqrt(horizontal * horizontal + forward * forward); // 計算輸入長度以正規化斜向移動
      const normalizedHorizontal = horizontal / inputLength; // 正規化水平方向輸入
      const normalizedForward = forward / inputLength; // 正規化前後方向輸入
      const moveX = normalizedHorizontal * Math.cos(azimuth) - normalizedForward * Math.sin(azimuth); // 依攝影機方位換算世界水平移動
      const moveZ = -normalizedHorizontal * Math.sin(azimuth) - normalizedForward * Math.cos(azimuth); // 依攝影機方位換算世界深度移動
      player.route = []; // 方向鍵接管角色並取消自動目的地
      player.moving = false; // 停止滑鼠點擊路徑移動
      player.manualMoving = true; // 啟用方向鍵即時控制狀態
      const movement = movePlayerWithSlide(player, moveX * 3 * delta, moveZ * 3 * delta, world.obstacles); // 依方向鍵移動並處理碰撞滑動
      if (Math.abs(movement.x) + Math.abs(movement.z) === 0) return false; // 撞到障礙物或平台邊界時不更新動畫
      const targetHeight = surfaceHeightAt(player.group.position.x, player.group.position.z) + 0.08; // 計算腳底所在平台或橋面的高度
      player.group.position.y += (targetHeight - player.group.position.y) * Math.min(1, delta * 12); // 平滑跨越平台與橋面的高度差
      animateCharacter(player.character, elapsed, true); // 擺動玩家手腳與寵物步伐
      return true; // 回報本影格已移動角色
    } // 結束方向鍵移動
    function onPointerDown(event) { // 按下滑鼠左鍵時開始攝影機拖曳
      if (event.button !== 0) return; // 忽略非左鍵操作
      dragging = true; // 啟用攝影機拖曳狀態
      pointerMoved = false; // 重設本次左鍵操作的拖曳狀態
      lastPointerX = event.clientX; // 記錄拖曳起始水平位置
      lastPointerY = event.clientY; // 記錄拖曳起始垂直位置
      pointerDownX = event.clientX; // 記錄點擊起始水平位置
      pointerDownY = event.clientY; // 記錄點擊起始垂直位置
      world.renderer.domElement.setPointerCapture(event.pointerId); // 保持拖曳期間接收滑鼠事件
      world.renderer.domElement.classList.add("is-dragging"); // 切換拖曳中的游標樣式
      event.preventDefault(); // 避免拖曳時選取頁面內容
    } // 結束左鍵按下處理
    function onPointerMove(event) { // 拖曳時旋轉攝影機並調整俯視角
      if (!dragging) return; // 未拖曳時不變更攝影機
      if (!pointerMoved && Math.hypot(event.clientX - pointerDownX, event.clientY - pointerDownY) < 5) return; // 區分一般點擊與攝影機拖曳
      pointerMoved = true; // 標記本次操作為攝影機拖曳
      const deltaX = event.clientX - lastPointerX; // 計算滑鼠水平移動距離
      const deltaY = event.clientY - lastPointerY; // 計算滑鼠垂直移動距離
      azimuth -= deltaX * 0.006; // 依水平拖曳旋轉攝影機
      elevation = THREE.MathUtils.clamp(elevation - deltaY * 0.006, minElevation, maxElevation); // 依垂直拖曳調整俯視角並限制在 15 至 50 度
      lastPointerX = event.clientX; // 更新上一次滑鼠水平位置
      lastPointerY = event.clientY; // 更新上一次滑鼠垂直位置
      updateCamera(); // 套用新的攝影機角度
    } // 結束拖曳移動處理
    function onPointerUp(event) { // 放開滑鼠時結束攝影機拖曳
      if (!dragging || (event.type === "pointerup" && event.button !== 0)) return; // 忽略無效或非左鍵放開事件
      if (event.type === "pointerup" && !pointerMoved) setPlayerDestination(event); // 未拖曳時將點擊位置設為玩家目的地
      dragging = false; // 停止攝影機拖曳
      world.renderer.domElement.classList.remove("is-dragging"); // 還原一般游標樣式
      if (event && world.renderer.domElement.hasPointerCapture(event.pointerId)) world.renderer.domElement.releasePointerCapture(event.pointerId); // 釋放滑鼠事件捕捉
    } // 結束左鍵放開處理
    function updateCameraFollow(delta) { // 讓透視攝影機平滑跟隨玩家
      desiredCameraTarget.set(player.group.position.x, 0.72, player.group.position.z); // 將攝影機中心對準玩家所在位置
      const smoothing = 1 - Math.exp(-5 * delta); // 計算與影格率無關的平滑係數
      world.target.lerp(desiredCameraTarget, smoothing); // 平滑移動攝影機注視目標
      updateCamera(); // 依玩家位置更新攝影機
    } // 結束攝影機跟隨更新
    world.renderer.domElement.addEventListener("pointerdown", onPointerDown); // 註冊滑鼠左鍵按下事件
    world.renderer.domElement.addEventListener("pointermove", onPointerMove); // 註冊滑鼠拖曳移動事件
    world.renderer.domElement.addEventListener("pointerup", onPointerUp); // 註冊滑鼠放開事件
    world.renderer.domElement.addEventListener("pointercancel", onPointerUp); // 註冊拖曳取消事件
    world.renderer.domElement.addEventListener("lostpointercapture", onPointerUp); // 註冊滑鼠捕捉失效事件
    if (container !== document.body) container.appendChild(world.renderer.domElement); // 將畫布加入指定容器
    updateCamera(); // 套用初始攝影機位置
    return { render: function (delta) { const frameDelta = Math.min(delta, 0.05); elapsed += frameDelta; world.movers.forEach(function (mover) { updateMover(mover, elapsed); }); updatePlayer(player, frameDelta, elapsed, world.obstacles); updateRemotePlayers(frameDelta); activeQuiz = updateQuizArrival(player, world.stamps, activeQuiz); updateCameraFollow(frameDelta); world.renderer.render(world.scene, world.camera); }, setViewSize: function (size) { viewSize = size; updateCamera(); }, setPlayerSettings: setPlayerSettings, movePlayerByInput: movePlayerByInput, getPlayerState: function () { return { x: player.group.position.x, z: player.group.position.z, r: player.group.rotation.y }; }, setRemotePlayers: setRemotePlayers, setRemotePlayerStyle: setRemotePlayerStyle, getStampMarkers: getStampMarkers, getStampStatus: getStampStatus, answerQuestion: answerQuestion, dismissQuiz: dismissQuiz, resize: function (width, height) { world.camera.aspect = width / height; world.camera.updateProjectionMatrix(); world.renderer.setSize(width, height); }, dispose: function () { world.renderer.domElement.removeEventListener("pointerdown", onPointerDown); world.renderer.domElement.removeEventListener("pointermove", onPointerMove); world.renderer.domElement.removeEventListener("pointerup", onPointerUp); world.renderer.domElement.removeEventListener("pointercancel", onPointerUp); world.renderer.domElement.removeEventListener("lostpointercapture", onPointerUp); remotePlayers.forEach(function (entity) { world.scene.remove(entity.group); disposeCharacter(entity.group); }); remotePlayers.clear(); disposeCharacter(player.group); world.renderer.dispose(); world.renderer.domElement.remove(); } }; // 回傳渲染、縮放、題目與玩家控制方法
  } // 結束場景介面建立
  window.Scene3D = { create: create }; // 將場景建立方法提供給 sketch.js
})(); // 結束場景模組
