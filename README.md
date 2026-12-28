## UA Arena v2.11.0 趨勢圖縮放與每日冠軍

本版沿用既有戰績與 Firebase 規則，無須更新資料庫或搬移資料。

- 在「戰績趨勢」用 ＋／− 或雙指縮放時間軸，最大 32 倍。放大後可拖曳平移，按「重設」回到完整區間。點圖後也可用滑鼠滾輪、鍵盤 ＋／− 和 0。左右鍵逐期查看，Home / End 跳到首末時段。只有一個時段時，改選較細的時間單位可查看更多變化。
- 縮放只改變顯示範圍。若要改變累積起點或區間分析的統計範圍，請改用日期篩選。
- 「區間分析 → 每日分期勝率」按台北時間每天重新計算。排行涵蓋所選日期的全團所有牌組。即使只看一位玩家、指定牌組或切換時間單位，也能比較全團的每日冠軍。個人戰團的訪客沿用「訪客玩家」合併統計。
- 每日門檻預設出賽 1 場，可改為至少 2、3 或 5 場。達到門檻且至少一勝的玩家中，當日勝率最高者取得冠軍。比較時使用未四捨五入的勝率，並列者各計一次。無人符合條件的日期保留戰績，不頒發冠軍。
- 奪冠率為奪冠次數除以達到場次門檻的天數。每日戰績由新到舊，每頁最多 7 個對戰日，展開日期可查看所有出賽玩家的勝敗與當日勝率。

## UA Arena v2.10.0 戰績趨勢與對戰查詢

**上線順序**　請先比對並發布本版 [firestore.rules](./firestore.rules)，再將網站合併至主分支。GitHub Pages 只部署網站。若 Firebase 仍使用舊規則，填寫時長或更正計時、錦標賽牌組時可能出現權限錯誤。現有戰績不需搬移。

### 戰績趨勢

從側欄、手機的「更多」或「戰績紀錄」進入。預設顯示本團每位出賽玩家的累積勝率。點圖例或選玩家後，可再限定一副牌組。選「全團總場次」會清除玩家與牌組限制，每場只算一次。

- 可選勝率、出賽場次、勝場、平均時長、全團總場次。以台北時間按小時、日、週或月分組，週一為每週起點。優先採用實際對戰時間，舊資料缺少時間時採用登錄時間。
- 「累積」從所選範圍第一場開始。「分期」計算各時段自己的數值。只有一個時段時，圖表顯示單點。可點選圖表、按左右鍵或使用圖下按鈕查看數值。
- 「近況變化」用最近 5 場勝率減去先前 5 場勝率，單位為百分點，區間內至少需有 10 場。已撤銷的戰績、僅記賽程的訪客賽和輪空都不計入。

### 對戰時長與編輯

計時 Quick Match 沿用扣除暫停後的 `timing.elapsedMs`。一般戰績、未計時速配與正式錦標賽戰績可選填分秒，範圍為 1 秒至 24 小時，存入 `durationMs`。沒有時長的舊戰績顯示「時長未記錄」，不列入平均。戰績查詢以 10、20、30 分鐘區分，正好達到分界時歸入下一區間。

從「對戰詳情」的「設定」進入編輯。新選擇的牌組必須屬於該玩家且仍在使用。原本已封存的牌組可在玩家不變時保留。

| 戰績類型 | 可編輯者 | 可更正內容 |
| --- | --- | --- |
| 一般、未計時速配 | 登錄者或戰團房主 | 玩家、雙方牌組、勝者、先後攻、日期時間、時長與備註 |
| 已計時速配 | 登錄者、雙方玩家或戰團房主 | 雙方牌組、勝者與備註。歷史畫面套用正式戰績的牌組，原始計時與回合保留 |
| 錦標賽正式戰績 | 原登錄的賽事房主 | 雙方牌組與時長。勝者、積分及晉級結果維持原樣 |

### 牌組詳情與上一頁

在對戰詳情點牌組名稱，或從牌組收藏、玩家名片進入牌組詳情，再按「對手牌組戰績」。可搜尋玩家或牌組，並依場次、勝率、勝場或敗場排序。自己的牌組統計所有已加入戰團，其他玩家只計目前戰團。不同持有者的同名牌組分開計算，個人戰團的訪客牌組按名稱及顏色區分。

多層視窗可按「上一頁」、取消或 Esc 回到上一層，保留原本的捲動位置。按右上角 × 可直接回到原列表。

## 錦標賽：單淘汰／瑞士制與訪客名單（2026-11-27）

- 建立錦標賽時選擇 **單淘汰**（原有賽制）或 **瑞士制**，賽制建立後固定不可修改；舊賽事預設視為單淘汰。
- 建立賽事後先在「參賽者名單」加入目前戰團的正式成員，也可手動輸入不需帳號的訪客（每場最多 32 人）。暱稱不得重複，避免公開觀賽頁面混淆。
- 參賽名單建立完畢，房主按 **確認名單 · 產生對戰順序** 後才開始賽事；開始後名單鎖定。
- 瑞士制輪數依人數自動計算（2–32 人為 1–5 輪），勝／輪空各得 1 分、敗 0 分。每輪全部完成後自動依積分配對下輪，盡量避免重複對手；奇數人輪空盡量不重複。排名依積分、對手分（Buchholz）、勝場、原始名單順序排列。輪數結束後取前 3 名。
- **已註冊玩家且雙方有啟用中的牌組**：維持原本選牌組、先後攻、時間的正式戰績登錄，計入總覽與勝率。**訪客參與，或任一方沒有可用牌組**：可以只登錄錦標賽勝負，不建立正式戰績，不影響玩家或牌組勝率。
- 公開觀賽頁仍唯讀，只顯示名稱、積分及賽程，不公開私人戰團識別碼或使用者 UID。
- **部署依賴**：新的賽事文件新增 `format` 欄位。請在 Firebase Console 或經核准的 Firebase CLI 流程**先發布本版 `firestore.rules`**，再把本版網站佈署到 GitHub Pages。僅推送 GitHub 不會更新 Firebase 規則。新賽事建立若顯示 `Missing or insufficient permissions`，請優先確認規則是否已發布。
- 瑞士制中的簡易勝負登錄沒有撤銷功能；若填錯勝者，請由房主刪除整場賽事重新建立。正式上線前建議先在測試環境檢查奇數人輪空、全部結果填完的自動配對、訪客勝負與刪除賽事。

# UA Arena v2.2.1 — 自動換回合、決定先後攻、牌組分析

- **Quick Match**：新計時場次需先點「開始決鬥」，由瀏覽器的安全亂數選出可決定先後攻的玩家。該玩家選擇自己先攻或後攻，記錄 `decider` 與 `firstPlayer`，但此時**不啟動計時**；必須由先攻那一側點「回合開始」才啟動。每次點「回合結束」即把正在計時的玩家轉換為對手，無需再點第二次開始。舊計時資料若沒有新欄位仍採用相容模式。
- **登錄戰績**：一般對戰、未計時速配、錦標賽與新計時速配的正式戰績，均可記錄 `firstPlayer`；既有歷史資料不回填、不推測。戰績詳情的牌組名稱旁只對已記錄的新戰績顯示「先攻／後攻」。
- **個人資料**：保留原本總場次／總勝敗／總勝率，再額外顯示先攻勝場、後攻勝場及詳細彈窗。角色勝率的分母只包含有明確先後攻記錄的有效戰績。
- **牌組收藏及名片**：點牌組封面進入唯讀詳情，包含出場、勝敗、勝率、建立日期、先後攻勝場與勝率，以及「最常擊敗」和「最常敗給」的玩家與牌組名稱（按對手玩家＋牌組組合統計）。右上角齒輪設定僅開放本人編輯名稱／顏色／封面或封存；戰績不可直接編輯。牌組卡片另顯示先攻／後攻勝場。
- **測試**：單元測試涵蓋決鬥抽選、先攻者啟動、回合立即交棒、不可未開賽就保存結果，以及缺欄位的歷史兼容。

## 發布前必須更新 Firestore Rules

新 Quick Match 會儲存 `duelRolled`、`decider` 與 `firstPlayer`，正式對戰可包含 `firstPlayer`。**GitHub Pages 部署不會將規則同步到 Firebase**：開啟 [Firebase Console → Firestore → Rules](https://console.firebase.google.com/project/ua-arena-web/firestore/rules)，以 [GitHub 的最新 firestore.rules](https://github.com/samuel8796/ua-arena-web/blob/main/firestore.rules) 完整內容取代後點 **Publish**。若未發布，新計時場次與含先後攻的戰績可能遇到 `permission-denied`。

建議實機驗收：兩位玩家建立一場新的計時對戰 → 開始決鬥 → 抽出決定者 → 選先攻 → 確認倒數仍為 30:00 → 由先攻者開始 → 結束回合、確認直接換另一位倒數 → 登錄勝者 → 戰績詳情及牌組的先後攻數字更新。

---

# UA Arena v2.1 — 個人資料彈窗、計時牌組圖片、錦標賽正式戰績

- **個人資料**：玩家名片設定及帳號資訊從主頁移到「個人簡介」下方兩個獨立彈窗；Email 僅放在帳號資訊彈窗。
- **Quick Match**：計時對戰的兩位玩家皆顯示牌組封面及牌組名稱（保持手機雙欄）；勝率不顯示在計時卡片。
- **個人牌組**：新增勝率（高至低）、出場次數（多至少）、名稱排序；零場次牌組不排在實際出賽的牌組前。
- **錦標賽**：建立時記錄舉辦日期／時間。抽籤後，房主點選每場「詳細設定」，固定兩位參賽玩家，選擇各自啟用的牌組、勝者、實際對戰時間與備註。
- **正式戰績**：每場錦標賽結果會以原本的 `groups/{gid}/matches` 資料結構保存，並帶有 `tournamentId`、`tournamentRound`、`tournamentMatch`、`tournamentTitle`。與晉級狀態同一個 Firestore transaction 提交，避免重複記錄。計入總覽、玩家勝率、牌組勝率及連勝；戰績頁分為一般對戰與錦標賽兩段顯示。
- **房主刪除**：刪除賽事時，對應的正式戰績、報名申請、私人賽事與公開觀賽投影、公開投影 owner metadata 會一起在 transaction 中刪除。只有錦標賽的 `createdBy` 可執行。為避免資料遺漏，若結果數量或賽程版本不一致，刪除會拒絕並顯示錯誤。
- **舊賽事**：原本只標記晉級結果、沒有選牌的舊對戰不會被自動變成正式牌組戰績；原本的賽事排名與獎牌仍可正常查看。

## 必要：手動發布新的 Firestore Rules

**GitHub Pages 部署僅更新前端，不會發布規則至 Firebase。** v2.1 新增正式錦標賽對戰欄位、賽事時間和房主刪除權限。更新前，Firebase 可能回報 `Missing or insufficient permissions`。

1. 取得本 repo 的完整 [firestore.rules](https://github.com/samuel8796/ua-arena-web/blob/main/firestore.rules)。
2. 開啟 [Firebase Console → Cloud Firestore → Rules](https://console.firebase.google.com/project/ua-arena-web/firestore/rules)。
3. 貼上並按 **Publish**，再以房主帳號測試建立賽事、記錄一場選牌戰績與刪除測試賽事。

*所有刪除均為永久刪除，請先使用測試賽事驗證。*

---

# UA Arena v1.7 — 放大牌組圖片與自訂玩家頭像

- **戰績詳情**：兩位玩家的牌組改成上半部大幅封面圖、下半部玩家暱稱、牌組名稱、勝負狀態，手機維持雙欄且避免圖片拉伸造成跑版。
- **玩家名片**：依照每副牌組在目前戰團的勝率排序，最多五副，使用上圖下資訊的卡片呈現。原先的最愛牌組可在前五名內顯示標記。
- **玩家頭像**：個人資料可以直接上傳與移除頭像。圖片會在瀏覽器中央裁切成正方形、縮小至 192px 以下並轉成小型 JPEG；原始照片不會上傳。頭像顯示在個人資料、側邊欄、排行榜、玩家名片與對戰詳情。
- **資料儲存**：頭像保存在本人 `/users/{uid}` 與所屬戰團 `/groups/{gid}/members/{uid}` 的 `avatarData`，只有本人能修改。團員能讀取其所加入戰團的成員頭像，非成員不能存取團員清單。
- **舊資料**：原有牌組封面與歷史戰績都不需修改，沒有頭像或牌組封面時顯示預設佔位。

## 需要手動發布 Firestore Rules（重要）

頭像新增 `avatarData` 欄位及有限格式／大小驗證，**GitHub Pages 部署不會自動套用 Firestore Rules**。開啟 https://console.firebase.google.com/project/ua-arena-web/firestore/rules ，把 https://github.com/samuel8796/ua-arena-web/blob/main/firestore.rules 的完整規則更新到 Firebase 並 Publish；否則上傳頭像會出現 permission-denied。牌組圖片放大不需更動資料庫。

---

# UA Arena Web v1.5 — 勝率、歷史戰績、詳情與手機版

本次更新會**保留既有團員、牌組、戰績與錦標賽**，不需要搬移資料；原有的 createdAt 繼續代表系統登錄時間。

- **每副牌組勝率**：帳號個人頁跨已加入戰團彙總各牌組的總場次、勝敗、勝率；牌組收藏卡、團內玩家名片也顯示使用勝率。最愛牌組的「跨團勝率」是本人儲存公開名片時的快照。
- **名片預設勾選全部**：新設定頁預設顯示簡介、目前團戰績、個人總戰績及最愛牌組；勾選不代表已公開，必須由本人儲存。既有玩家已設定的隱藏選項不會被強制開啟。
- **對戰時間**：一般登錄和 Quick Match「不計時」可填過去的實際對戰日期時間。計時對戰以計時啟動時間為準。新紀錄額外存 playedAt，原 createdAt 維持系統時間。舊紀錄沒有 playedAt 時自動沿用 createdAt。
- **戰績查詢**：依玩家、開始日期和結束日期篩選。畫面顯示有效場次，篩選玩家時顯示他的勝敗和勝率；不選玩家時顯示各參賽者在篩選結果中的勝率。撤銷紀錄不列入勝率。
- **對戰詳情**：清單只列玩家、勝者與日期；點擊後才顯示牌組、對戰時間、系統登錄時間、登錄者、備註，以及計時對戰的雙方用時及逐回合資訊。
- **Quick Match 清單**：加入日期時間，雙方玩家可刪除清單項目。這是**軟隱藏**，不會刪除原始計時或已儲存戰績；如須讓戰績不計分，請到戰績詳情按「撤銷」，兩位參賽玩家都可執行。未結束的場次刪除時會先取消計時。
- **手機版**：重排日期篩選、玩家卡、牌組統計、對戰詳情與速配清單，減少窄螢幕橫向溢出。

## v1.5 Firebase 上線步驟（必做）

1. 前往 <https://console.firebase.google.com/project/ua-arena-web/firestore/rules>。
2. 開啟 <https://github.com/samuel8796/ua-arena-web/blob/main/firestore.rules> → Raw，複製整份最新版並完整取代 Firebase 規則，按 Publish。
3. 重新整理網站並登出、重新登入。用 A、B 兩個帳號驗證：可回填昨天的戰績、可依日期篩選、雙方都能撤銷戰績、計時結束後雙方都能刪除速配清單。
4. 回到「個人資料」確認牌組跨團勝率，重新儲存自己的公開名片，朋友才會看到最愛牌組勝率快照。

**GitHub Pages 部署不會更新 Firestore Rules。** 不要開放所有人讀寫，也不要把 Firebase 私密憑證放進 GitHub。

---

# UA Arena Web v1.4 — 個人牌組・跨團戰績・公開名片

本次改版會**保留既有資料，且不刪除任何群組、牌組或戰績文件**。

## 核心調整

1. **帳號牌組庫**：新的牌組儲存在 `/users/{uid}/decks/{deckId}`，不再儲存在戰團；加入任何戰團都可以選用個人已建立的牌組。只能編輯、封存自己的牌組。
2. **舊版牌組相容**：登入時以背景程序從你已加入的戰團讀取過去**屬於你**的有效牌組，複製到個人牌組庫，並保留原先 document ID。原本 `/groups/{gid}/decks` 完全不刪除，供舊戰績與未完成搬移的其他玩家維持相容。已封存的舊牌組留在原群組作歷史參考。
3. **戰績仍由戰團保管**：原 `/groups/{gid}/matches` 不搬動，群組頁只看該團紀錄；個人資料頁會依參賽者 UID 跨所有已加入戰團統計有效對戰。代填但未參賽不計入，撤銷對戰不計入，訪客對戰計入本人總戰績。個人頁的各團「查看」可直接進入該團的我的對戰明細。
4. **自訂公開名片**：在「個人資料」調整是否開放個人簡介、目前戰團戰績、跨團總戰績快照及最愛牌組。名片使用獨立 `/playerCards/{uid}` 文件，不包含 Email 或私人對戰明細。名片只允許本人更新，其他已登入者只能讀取。總戰績快照需由本人再次儲存名片才會更新；目前戰團排行榜仍照團內實際戰績顯示。
5. **朋友牌組可選**：進行一般對戰或 Quick Match 時，系統從該團所有參賽者的個人牌組庫載入可選牌組；成員尚未登入完成舊牌組搬移前，仍可從當前團的舊牌組列表選擇。

## 上線前必做：發布 v1.4 Firestore Rules

1. 前往 <https://console.firebase.google.com/project/ua-arena-web/firestore/rules>。
2. 將 GitHub `main/firestore.rules` **全部內容**貼入（不是只更新某一小段）並按 **Publish**。
3. 等規則生效後重新整理網站，登入一次以觸發自己的舊牌組背景搬移。若原本在多個戰團建立過牌組，可以切換戰團檢查有沒有同一副牌組。
4. 用兩個不同的帳號測試：A 新增牌組，A 加入另一團仍可選；B 只能編輯自己的牌組；A 的個人頁顯示總戰績與逐團勝率；B 打開 A 名片只會看到 A 選擇公開的資料。

**部署順序與安全提醒**：GitHub Pages 只部署網站前端，**不會自動套用 Firestore Rules**。在 v1.4 Rules 尚未發布前，新的個人牌組寫入與公開名片儲存可能出現 `permission-denied`。禁止使用 `allow read, write: if true;`。牌組名稱、顏色、上傳的圖片允許其他*已登入*使用者讀取，以供團員選擇對手的牌組；請勿上傳私人敏感圖片。名片勾選「隱藏戰績」不會移除已在目前戰團排行榜中可見的資料。

---

# UA ARENA WEB v1.2

**LINE Bot 已取消。** 本專案是一套可部署至 GitHub Pages 的手機優先靜態網站，使用 Firebase Authentication + Cloud Firestore，並可選擇啟用 Firebase AI Logic (Gemini)。

## v1.3：個人戰團與野場訪客玩家

- 登入時自動替帳號建立「暱稱的戰團」（固定 `personal_<Firebase UID>`），舊帳號也會取得，不會重複建立。
- 個人戰團內提供虛擬「訪客玩家」供對戰／Quick Match 選擇。訪客不註冊、不成為正式成員。
- 訪客牌組當場填名稱與顏色，**僅保留在該筆勝負／計時紀錄**，不會新增到 `decks` 清單；自己的牌組仍從正式清單選擇。
- 支援一般戰績、Quick Match 不計時與 30 分鐘計時；訪客勝敗併計為整體路人對手的紀錄，不代表同一位訪客。
- 為避免破壞現有社群，訪客選項只在自己的個人戰團出現。其他朋友戰團和錦標賽仍使用正式成員。
- **部署後必做：** 本 Repository 的 GitHub Pages 只部署前端，不會自動部署 Firestore Rules。請到 [Firebase Console / Firestore Rules](https://console.firebase.google.com/project/ua-arena-web/firestore/rules) 開啟 `(default)`，把根目錄 `firestore.rules` **全文替換並 Publish**。未發布前，新的訪客戰績會發生 `permission-denied`。
- 版本不會刪除或搬動舊戰團、牌組、對戰或錦標賽資料。

### 驗收
1. 登入 → 我的對戰團 → 切換到「暱稱的戰團」。
2. 建立自己的一副正式牌組。
3. 登錄對戰，自己 vs 訪客玩家，填訪客牌組名稱、顏色、勝者，儲存。
4. 戰績會列出訪客當場牌組；「我的牌組」不會出現訪客牌組。
5. Quick Match 選訪客，測試可計時與不計時，再切換回舊戰團確認沒有訪客選項。

## v1.1 新功能：Quick Match

使用者點擊側邊欄／手機底部的 **Quick Match（速配）**，先選擇兩位玩家、雙方牌組。**任何群組成員都能代填。**

- **開啟計時（預設）**：先建立計時場次，再由第一位玩家按 **回合開始** 才啟動 30:00 總倒數。一次僅能有一位玩家進行回合，結束時按 **回合結束**；下一位再按自己的 **回合開始**。總倒數不因回合間空檔或關閉網頁而停止。
- 即時顯示各玩家累計用時、剩餘時間、回合數以及未分配至個人的間隔時間，保留每回合起訖與耗時。時間到後不能開始新回合，但可結束現有回合並登錄勝負。
- **不開啟計時**：取消勾選，系統不建立計時 session，直接進入勝者與備註欄位，提交即新增對戰紀錄。
- **結束對戰**：由一位成員選出勝者，系統將計時 session 標記 finished，並在同一筆 Firestore transaction 中寫入 `matches`，避免多裝置重複提交。
- **取消本場**：放棄計時場次，不列入戰績。可在 Quick Match 場次列表查看已完成／已取消的計時歷史。
- **恢復計時**：瀏覽器重新整理後，回到 Quick Match 並選擇尚未完成的計時場次；在 Firebase 模式下，多位成員會透過 `onSnapshot` 即時同步狀態，操作使用 transaction 來避免並行覆寫。 
- **結果紀錄**：Match History 中可看到兩人的用時 A/B，點擊可回到該場的詳細回合紀錄。

> **重要**：用時是由客戶端記錄的時間戳，Firebase Rules 會檢查操作時間範圍及狀態，但無法防止有意操作或修改客戶端時鐘。僅作朋友間參考，不能視為正式競賽裁定。當時間歸零也**不會自動判勝者**。

## 已提供的功能

- Email / 密碼登入與註冊；亦提供 Google 登入（必須先在 Firebase Console 啟用供應商）
- 建立對戰群組，使用邀請連結加入；一位玩家可加入多個群組
- 團體共用玩家名單，登入後自動識別當前玩家
- 牌組管理：**圖片、名稱、顏色**；持有者從群組玩家選擇
- 任何已登入群組成員可單獨替 **任意兩位成員** 登錄一場對戰，並保存真正提交者
- 對戰歷史、勝率、玩家排行、各玩家常用／勝場最多／敗場最多牌組
- 牌組封存，舊戰績仍保留；比賽撤銷（不改寫舊結果）
- 可選的 UA 專用 Gemini 規則問答（Firebase AI Logic + App Check）
- 無 Firebase 設定時可操作展示版，僅存於本機瀏覽器（**不是多人同步的正式資料**）

## 系統限制與注意

1. GitHub Pages 只託管 HTML/CSS/JS；跨裝置登入與同步依賴 **你自己的 Firebase 專案**，因此未填 Firebase 設定前不能宣稱已正式上線。
2. Firebase Web App 的 `apiKey`、`authDomain` 等設定可公開，**必須**發佈本專案的 `firestore.rules` 才能限制資料存取。**絕對不要**將 Firebase service account JSON、Gemini Developer API Key、管理員憑證寫入 GitHub。
3. 圖片上傳會在瀏覽器壓縮至約 150 KB 以下的 JPEG Data URL，再放入 Firestore 文件。這適合小型私人社群；成長後應改用物件儲存服務。2026 年 Cloud Storage for Firebase 的預設儲存區需要 Blaze 計費方案。
4. Gemini 問答目前只有固定 UA 專用系統提示詞，**未建置官方 FAQ / PDF RAG 資料庫**；因此並不能保證回答等同於官方裁定。AI 需另行啟用。
5. Firebase 新建的 Firestore 資料不會自動同步之前的 Google Sheets，除非之後另外建置遷移作業。先前的 Google Sheet 不會受影響。
6. `groupId` 為隨機生成的邀請能力代碼；知道邀請連結且成功登入的人可加入。請勿公開散布連結。需要「邀請需管理員核准」時再新增後端審核機制。
7. 網站不是 BANDAI 或 UNION ARENA 官方網站；請使用自己拍攝或擁有授權的牌組圖片。

## 1. 取得原始碼與預覽

不需安裝 Node.js 或建置工具。將整個資料夾下載解壓後，在專案目錄啟動簡單 HTTP 伺服器：

```powershell
cd C:\UA_Arena_Web_v1
py -m http.server 8080
```

瀏覽器開啟 `http://localhost:8080` → **進入可操作展示**。瀏覽器直接以 `file://` 開啟 ES Modules 會遇到 CORS，請使用 HTTP 伺服器。

展示模式可新增／封存牌組、登錄／撤銷對戰、查看統計；展示模式資料只儲存在目前瀏覽器（localStorage）。

## 2. 建立 Firebase 專案（首次需手動授權）

前往 <https://console.firebase.google.com/> → **Add project** → 例如名稱 `ua-arena-web`。

### 2a. 建立 Web App

Project Overview → 點 **`</>` Web** 圖示 → Register app → 應用程式名稱 `UA Arena Web` → 取得：

```js
const firebaseConfig = {
  apiKey: '...',
  authDomain: 'YOUR_PROJECT.firebaseapp.com',
  projectId: 'YOUR_PROJECT',
  appId: '...',
  messagingSenderId: '...'
};
```

將值填到根目錄 `firebase-config.js` 中，**不要更改 property 名稱**。

注意：Firebase Web Config 不屬於祕密，但它也不會自動保護 Firestore，安全必須靠 Firestore Rules、App Check 及 Firebase 服務設定。

### 2b. 啟用 Authentication

Build → **Authentication** → **Get started** → Sign-in method：

- **Email/Password → Enable**（必須）。
- **Google → Enable**（可選，使用者才可以點 Google 登入）。
- Settings → **Authorized domains**：新增 `YOUR_GITHUB_USERNAME.github.io`（只輸入網域，不加 `https://`、repo 路徑）。用本機測試時確認 `localhost` 也在清單中；新建專案可能不會預設加 localhost。

### 2c. 啟用 Cloud Firestore

Build → **Firestore Database** → Create database → 選擇就近區域（例如 Asia 相關區域）→ 建立。首次可以選 Production mode，**接著務必發佈下面的規則**。

Firestore Database → **Rules** → 複製專案根目錄 `firestore.rules` **全部內容** → **Publish**。

**不要使用 `allow read, write: if true;`。** 規則會將對戰資料限制給群組成員、驗證牌組是否屬於參賽玩家、驗證勝者、禁止任意改寫或刪除勝負結果。

建議先於 Firebase Console Rules Playground 測試：未登入者無法讀取私人子集合、成員可新增牌組、非群組成員不能新增對戰。

## 3. 發佈 GitHub Pages

本版本包含 `.github/workflows/pages.yml`。它會在 `main` 分支更新時自動打包網站並部署至 GitHub Pages。**GitHub Repo → Settings → Pages → Build and deployment → Source 必須選 GitHub Actions**，不要依照舊版設定為 Deploy from a branch。

**這次連接的 GitHub 帳號是 `samuel8796`。截至 2026-11-03 尚未發現獨立的 `ua-arena-web` Repository；GitHub 連線不提供建立新 repo 的操作。** 為避免把 UA Arena 混入你既有的私人或無關專案，請先在 <https://github.com/new> 建立 `samuel8796/ua-arena-web` 公開 Repository（預設 main）。建立後即可把本壓縮包解壓，上傳整個檔案樹。


### 3a. 建立獨立 Repository

進入 <https://github.com/new>，建立新 Repo：

- Repository name: `ua-arena-web`
- Visibility: **Public**（GitHub Free 的 Pages 通常需要公開 repo；**資料本身不會放在 repo，而是 Firestore**）
- 可先不勾選 Initialize README，或直接建立後再上傳。

上傳本專案所有檔案，尤其是：`index.html`、`app.js`、`core.mjs`、`quick-core.mjs`、`firebase-adapter.js`、`firebase-config.js`、`demo-adapter.js`、`styles.css`、`firestore.rules`、`.nojekyll` 與 `assets/`。

這些檔案必須在 **repo 根目錄**，不要只把 ZIP 當成一個檔案上傳。`firestore.rules` 雖然保存在 repo，但需要你手動複製到 Firebase Console Publish；GitHub Pages 並不會自行部署資料庫規則。

### 3b. 啟用 GitHub Pages

Repo → **Settings → Pages** → Build and deployment：

- Source: **GitHub Actions**
- GitHub Actions → 確認 `Deploy UA Arena Web to GitHub Pages` workflow 已成功執行

GitHub Actions 顯示成功後取得：

```
https://YOUR_GITHUB_USERNAME.github.io/ua-arena-web/
```

**請以 GitHub Pages 介面實際顯示的 URL 為準。** Repo 名稱如果不同，URL 路徑也不同。

### 3c. 開啟正式網頁

先在 Firebase Authentication → Authorized domains 加入 `YOUR_GITHUB_USERNAME.github.io`，再打開 GitHub Pages 網站。

首次註冊一位使用者 → 建立群組 → 複製邀請連結 → 讓朋友以各自 Email 註冊並加入。

## 4. 端對端驗收

1. 帳號 A 註冊登入，建立 `UA 週末對戰團`。
2. 複製邀請連結，帳號 B（不同瀏覽器或無痕視窗）開啟，註冊登入並加入。
3. A 建立一副牌組（圖片、名稱、顏色）；B 建立一副牌組。
4. A 在 **對戰紀錄** 點「新增戰績」，可選 A/B 及兩副牌組，再選勝者，儲存。
5. B 刷新頁面，確認出現同一筆戰績，勝率、排行榜都更新。
6. A 可以繼續邀請 C，並**自行填寫 B 與 C 的比賽**，不需要 B/C 登入確認。
7. 嘗試非本群組帳號讀取資料，Firestore Rules 應拒絕。
8. 任一群組成員切換 Quick Match，先測試計時未勾選：選兩副牌組後直接選勝者，記錄立即出現在 Matches。
9. 另開一場勾選計時的 Quick Match：第一人按「回合開始」後倒數；按「回合結束」，第二人再開始。刷新與跨裝置時維持累計與目前回合。
10. 時間用完後應停止開啟新回合，但不會自動判定勝者。結束時由一人選勝者，Matches 應只有一列並可開啟詳細回合記錄。
11. 原提交者或群組建立者可撤銷錯誤紀錄；Firestore 保留該筆資料但統計會排除。

## 5. （可選）啟用 Gemini 規則助手

> **建議優先將登入、對戰與牌組驗收完成，再做 AI。** 這些步驟不會影響核心對戰功能。

1. Firebase Console → **AI Logic** → Get started → 選 Gemini Developer API 並完成服務啟用。免費額度依所選模型與官方當期規定而異。
2. Firebase Console → **App Check**，為你的 Web App 設定 **reCAPTCHA Enterprise** 站點金鑰，將 GitHub Pages hostname 加入允許網域。啟用 App Check 的 enforce，避免外部網站濫用你的模型額度。
3. 將公開的 **reCAPTCHA Enterprise site key** 填入 `firebase-config.js` 的 `aiSettings.recaptchaEnterpriseSiteKey`，並將 `aiSettings.enabled` 改為 `true`。
4. 推送 GitHub Pages 更新，進入「規則 AI」頁面測試。

**不要**將一般 Gemini Developer API Key 貼在 GitHub 網頁程式碼中；Firebase AI Logic 透過 Firebase 的代理服務處理後端模型金鑰，並可結合 App Check。固定 UA 系統提示詞寫在 `core.mjs`，需要官方精確裁定時仍應比對官方原始資料。適用版本：日文、英文、繁體中文、簡體中文、混合。

推薦官方規則連結：
- https://www.unionarena-tcg.com/tc/rules/
- https://www.unionarena-tcg.com/na/faq/
- https://www.unionarena-tcg.com/jp/

## 常見錯誤

| 問題 | 原因與修正 |
| --- | --- |
| 打開網站只看到「先體驗網站」 | `firebase-config.js` 仍是空白；請填 Firebase 設定後重新上傳 |
| Firebase `auth/unauthorized-domain` | GitHub Pages hostname 未加入 Authentication → Authorized domains |
| Firebase `auth/operation-not-allowed` | 尚未啟用 Email/Password 或 Google provider |
| Firestore `permission-denied` | 未 Publish 正確 `firestore.rules`、尚未加入群組，或 rules 與欄位不一致 |
| 邀請連結無法加入 | 請先註冊登入，並確認 `?join=GROUP_ID` 的連結完整 |
| 新增戰績無法選牌組 | 先替參賽玩家新增自己的牌組；牌組會依玩家自動篩選 |
| 圖片過大或無法上傳 | 會自動轉 JPEG 與壓縮；若仍過大請用較小尺寸照片 |
| 規則 AI 按鈕不能按 | 尚未啟用 AI Logic 與 App Check，這是正常的核心功能保護 |
| GitHub Pages 404 | 檔案未放 repo 根目錄、Pages source 未選 GitHub Actions 或網站尚未發佈 |

## 專案檔案

```
UA_Arena_Web_v1_1/
├── index.html                  # 網站入口
├── styles.css                  # 響應式 UI
├── app.js                      # 頁面、表單、事件、統計 UI
├── core.mjs                    # 統計與輸入驗證
├── quick-core.mjs              # Quick Match 計時狀態及統計（可純邏輯測試）
├── firebase-adapter.js         # Firebase Auth / Firestore / AI Logic
├── firebase-config.js          # 填自己的 Firebase Web 設定
├── demo-adapter.js             # 離線示範資料 (localStorage)
├── firestore.rules             # Firestore 存取安全政策
├── assets/favicon.svg         # 圖示
├── tests.mjs                   # 純邏輯測試
├── .nojekyll                   # GitHub Pages 原樣託管
├── .github/workflows/pages.yml # GitHub Pages 自動部署工作流程
├── firebase.json              # Firebase CLI Firestore Rules 設定
├── DEPLOYMENT-CHECKLIST.md    # 上線檢核
└── README.md                   # 這份文件
```

## 升級建議

可在下一版增加：個人檔案管理、牌組對戰相性、賽季篩選、CSV 匯入舊 Google Sheets、管理員核准邀請、圖片獨立儲存、正式官方 FAQ RAG、帳號忘記密碼與通知。

---

# v1.2 更新：個人資料、多對戰團、錦標賽與公開觀賽

## 功能

- 側邊欄「個人資料」：查看 Email、驗證狀態、所屬對戰團與當前團內戰績；修改全站暱稱與僅本人可見的簡介。暱稱會同步更新目前加入的各團玩家名單。
- 側邊欄「我的對戰團」：同一個 Email 可加入多個獨立團，快速切換或新增／加入團；戰績與牌組仍按群組隔離。
- 側邊欄「錦標賽」：團員建立賽事成為房主、其他團員提出報名、房主核准（或直接選入團員）；2–32 人單敗淘汰、抽籤、輪空、自動晉級、登錄最終冠軍。
- 錦標賽公開觀賽連結：`?watch=<publicTournamentId>`，無須登入。公開 Firestore 文件只含賽事名稱、房主暱稱、參賽暱稱、賽程及勝者，不含玩家 UID、email、團 ID、私人牌組與戰績。即時監聽主持人更新。
- 觀賽連結與加入對戰團邀請連結為兩種獨立網址。觀賽不授予加入團的權限。

## 重要：第一次部署 v1.2 必須更新 Firestore Rules

GitHub Pages 的部署只更新網站，**不會自動發佈 Firestore 安全規則**。新版登入及原有戰績保留，但若尚未更新 Rules，點「建立錦標賽」或儲存個人簡介會出現 `permission-denied`。

1. 開啟 <https://console.firebase.google.com/project/ua-arena-web/firestore/rules>。
2. 將目前 GitHub 專案根目錄的 `firestore.rules` **整份**貼入，不能只貼新增片段。
3. 點 **Publish**，確認成功。舊的 groups、decks、matches、quickMatches 權限均保留。
4. 建立一場測試錦標賽，確認參賽、核准、抽籤、公開觀賽及晉級。觀賽使用無痕模式、不登入 Firebase 進行驗證。

**賽事房主**為建立該錦標賽的對戰團成員；可以編輯參賽名單、核准報名、抽籤、記錄勝者。**參賽者**為對戰團成員；可以送出報名申請，由房主核准；賽程開始後只能查看狀態，勝者由房主確認。**訪客**不需帳號，可透過公開連結唯讀觀看。

## AI 規則助手：需額外一段 Firebase Console 設定

依 Firebase 官方文件，2026-11-02 起 Firebase AI Logic 已要求 Firebase App Check。前端已接好 SDK 與 UA 規則提示詞，但**未設定 App Check 網站金鑰時仍會停用送出按鈕**，以防止公開 GitHub Pages 被濫用。

1. 在 Firebase Console 選擇 **AI Logic** → **Get started**，選擇 **Gemini Developer API**，按照步驟啟用；不需要將 Gemini API Key 複製到網頁或 GitHub。
2. 到 **Security → App Check**，將已註冊的 Firebase Web App 設成 **reCAPTCHA Enterprise** 提供者，新增允許網站的網域 `samuel8796.github.io`，取得**公開 Site Key**。
3. 在 App Check → APIs，確認 **Firebase AI Logic** 已強制執行 App Check。
4. 將可公開的 reCAPTCHA Enterprise Site Key 填進 `firebase-config.js` 的 `aiSettings.recaptchaEnterpriseSiteKey`，GitHub Pages 會重新部署。不要填秘密金鑰。可能需要先完成 Google Cloud reCAPTCHA Enterprise 網站金鑰註冊。
5. 使用正式網站問一個 UA 規則問題。系統會顯示「AI 已啟用」。**AI 仍沒有官方規則文件的檢索資料庫**，對不確定的裁定會說明無法確認，不應當成官方判決。

官方操作說明：<https://firebase.google.com/docs/ai-logic/get-started?platform=web> 、<https://firebase.google.com/docs/ai-logic/app-check>。

## 錦標賽與 Quick Match 的關係

目前 v1.2 錦標賽由房主在賽程中直接選勝者，未自動綁定 Quick Match 計時紀錄；一般戰績與 Quick Match 仍沿用原有獨立資料。未來可以再增加「指定一場 Quick Match 作為錦標賽對戰」以保留每回合時間證據。
