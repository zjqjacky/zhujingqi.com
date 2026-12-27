function renderPager() {
	const pager = $("postPager");
	if (!pager) return;
	if (guestMode) {
		pager.innerHTML = "";
		return;
	}
	pager.innerHTML = "";
	const maxPage = Math.max(1, Math.ceil(totalPostCount / getPostsPerPage()));
	const makeBtn = (text, page, cls = "pageBtn", disabled = false, active = false) => {
		const b = document.createElement("button");
		b.className = cls + (active ? " active" : "");
		b.textContent = text;
		b.disabled = disabled;
		if (!disabled && page) {
			b.onclick = () => loadPosts(page);
		}
		return b;
	};
	if (isWatchMode()) {
		pager.appendChild(makeBtn("‹", postPage - 1, "navBtn", postPage <= 1));
		pager.appendChild(makeBtn("›", postPage + 1, "navBtn", postPage >= maxPage));
		return;
	}
	const addEllipsis = () => {
		const s = document.createElement("span");
		s.className = "ellipsis";
		s.textContent = "...";
		pager.appendChild(s);
	};
	pager.appendChild(makeBtn("‹", postPage - 1, "navBtn", postPage <= 1));
	const pages = [];
	if (maxPage <= 7) {
		for (let i = 1; i <= maxPage; i++) pages.push(i);
	} else {
		pages.push(1);
		let start = Math.max(2, postPage - 2);
		let end = Math.min(maxPage - 1, postPage + 2);
		if (start > 2) pages.push("...");
		for (let i = start; i <= end; i++) pages.push(i);
		if (end < maxPage - 1) pages.push("...");
		pages.push(maxPage);
	}
	for (let item of pages) {
		if (item === "...") {
			addEllipsis();
		} else {
			pager.appendChild(
				makeBtn(String(item), item, "pageBtn", false, item === postPage)
			);
		}
	}
	pager.appendChild(makeBtn("›", postPage + 1, "navBtn", postPage >= maxPage));
	pager.appendChild(makeBtn("»", maxPage, "navBtn", postPage >= maxPage));
	const jumpInput = document.createElement("input");
	jumpInput.type = "text";
	jumpInput.className = "jumpInput";
	jumpInput.placeholder = t("jump_ph");
	jumpInput.inputMode = "numeric";
	const jumpGo = document.createElement("button");
	jumpGo.className = "jumpGo";
	jumpGo.textContent = "GO";
	const doJump = () => {
		const val = parseInt(jumpInput.value, 10);
		if (!isNaN(val) && val >= 1 && val <= maxPage) {
			loadPosts(val);
		}
	};
	jumpInput.onkeydown = (e) => {
		if (e.key === "Enter") doJump();
	};
	jumpGo.onclick = doJump;
	pager.appendChild(jumpInput);
	pager.appendChild(jumpGo);
}
function renderPostFilters() {
	const search = $("postSearch");
	const tagBar = $("postTagBar");
	if (!search || !tagBar) return;
	const isMobile = window.innerWidth <= 800;
	const tagDisplayMap = {
		"全部": t("filter_all"),
		"关注": t("filter_following"),
		"公告": t("filter_announce"),
		"其它": t("filter_other")
	};
	for (const d of defaultTags) tagDisplayMap[d] = t(defaultTagKeys[d]) || d;
	search.value = postSearch;
	tagBar.innerHTML = "";
	const mobileOnlyTags = ["全部", "关注", "公告"];
	for (const tag of filterTags) {
		if (isMobile && !mobileOnlyTags.includes(tag)) continue;
		const chip = document.createElement("span");
		chip.className = "postTagChip" + (tag === activePostTag ? " active" : "");
		chip.textContent = tagDisplayMap[tag] || tag;
		chip.onclick = () => {
			activePostTag = tag;
			postSearch = "";
			activePostDay = "";
			$("postSearch").value = "";
			renderPostFilters();
			syncUrlFromQuery();
			loadStats();
			loadPosts(1);
		};
		tagBar.appendChild(chip);
	}
	// AI 按钮已移除（AI 功能暂时下线）
	// const aiChip = document.createElement("span");
	// aiChip.className = "aiAskChip";
	// aiChip.innerHTML = '<img class="aiAskIcon" src="icon/jackyai.svg" alt="AI" onerror="this.style.display=\'none\'">' + t("ai_entry");
	// aiChip.onclick = openAIModal;
	// tagBar.appendChild(aiChip);
	$("searchBtn").onclick = () => {
		applyQuery(search.value);
		syncUrlFromQuery();
		loadStats();
		loadPosts(1);
		closeSearchSheet();
	};
	search.onkeydown = e => {
		if (e.key === "Enter") {
			applyQuery(search.value);
			syncUrlFromQuery();
			loadStats();
			loadPosts(1);
			closeSearchSheet();
		}
	};
	if (typeof renderPostTimeline === "function") renderPostTimeline();
}
function applyQuery(raw) {
	postSearch = (raw || "").trim();
	activePostDay = "";
	const matchedTag = ["关注", ...defaultTags, "公告"].find(t => t === postSearch);
	if (matchedTag) {
		activePostTag = matchedTag;
		postSearch = "";
	}
	renderPostFilters();
}
function syncUrlFromQuery() {
	const parts = [];
	// 保留 @ 字符，地址栏显示成 ?q=@Jacky 而不是 ?q=%40Jacky
	if (postSearch) parts.push("q=" + encodeURIComponent(postSearch).replace(/%40/g, "@"));
	if (activePostDay) parts.push("d=" + encodeURIComponent(activePostDay));
	const qs = parts.join("&");
	const target = qs ? ("?" + qs) : window.location.pathname;
	if (target === window.location.pathname + window.location.search) return;
	history.pushState(null, "", target);
}
async function renderPostTimeline() {
	const el = $("postTimeline");
	if (!el) return;
	try {
		const tz = -new Date().getTimezoneOffset();
		const cacheKey = "tlDays_" + tz;
		let cached = null;
		try {
			const raw = sessionStorage.getItem(cacheKey);
			if (raw) {
				cached = JSON.parse(raw);
				if (Date.now() - cached.ts > 5 * 60 * 1000) cached = null;
			}
		} catch {}
		let days = cached ? cached.data : null;
		if (!days) {
			days = await apiGet("/api/posts/days?days=7&tz=" + tz);
			try {
				sessionStorage.setItem(cacheKey, JSON.stringify({
					ts: Date.now(),
					data: days
				}));
			} catch {}
		}
		if (!Array.isArray(days) || !days.length) {
			el.classList.remove("show");
			return;
		}
		const todayLocal = new Date(Date.now() + tz * 60000).toISOString().slice(0, 10);
		el.innerHTML = "";
		el.classList.add("show");
		const allBtn = document.createElement("button");
		allBtn.type = "button";
		allBtn.className = "timelineAll" + (activePostDay ? "" : " active");
		allBtn.textContent = t("filter_all");
		allBtn.onclick = () => {
			if (!activePostDay) return;
			activePostDay = "";
			renderPostFilters();
			syncUrlFromQuery();
			loadStats();
			loadPosts(1);
			closeSearchSheet();
		};
		el.appendChild(allBtn);
		const line = document.createElement("div");
		line.className = "timelineLine";
		for (const d of days) {
			const isActive = activePostDay === d.day;
			const node = document.createElement("button");
			node.type = "button";
			node.className = "timelineNode" + (d.count ? "" : " empty") + (isActive ? " active" : "");
			const label = d.day === todayLocal ? t("timeline_today") : d.day.slice(5).replace("-", "/");
			node.title = t("timeline_posts", d.count) + " · " + d.day;
			node.innerHTML = `<span class="tl-dot"></span><span class="tl-label">${label}</span>`;
			node.onclick = () => {
				if (activePostDay === d.day) {
					activePostDay = "";
				} else {
					activePostDay = d.day;
					activePostTag = "全部";
					postSearch = "";
					const s = $("postSearch");
					if (s) s.value = "";
				}
			renderPostFilters();
			syncUrlFromQuery();
			loadStats();
			loadPosts(1);
			closeSearchSheet();
		};
		line.appendChild(node);
		}
		el.appendChild(line);
	} catch {
		el.classList.remove("show");
	}
}
async function fetchPostPage(page = 1, perPage = getPostsPerPage()) {
	let authorsParam = "";
	if (activePostTag === "关注" && currentUser) {
		const followedIds = await getFollowedIds();
		if (followedIds.size) {
			authorsParam = "&authors=" + [...followedIds].join(",");
		} else {
			return {
				posts: [],
				count: 0
			};
		}
	}
	const q = buildPostQuery(page, perPage);
	let result;
	if (postSearch && postSearch.startsWith("@")) {
		const uname = postSearch.slice(1).trim();
		if (!uname) return {
			posts: [],
			count: 0
		};
		try {
			result = await apiGet("/api/posts?search=" + encodeURIComponent(postSearch) + "&page=" +
				page + "&perPage=" + perPage + (activePostTag && activePostTag !== "全部" &&
					activePostTag !== "其它" && activePostTag !== "关注" ?
					"&tag=" + encodeURIComponent(activePostTag) : "") + (currentUser ?
					"&userId=" + currentUser.id : "") + authorsParam);
		} catch {
			return {
				posts: [],
				count: 0
			};
		}
	} else {
		result = await apiGet("/api/posts" + q + authorsParam);
	}
	return {
		posts: result.posts || [],
		count: result.count || 0
	};
}
let followedIdsCache = null;
let followedIdsCacheTime = 0;
const FOLLOWED_IDS_TTL = 30000;
async function getFollowedIds() {
	const now = Date.now();
	if (followedIdsCache && now - followedIdsCacheTime < FOLLOWED_IDS_TTL) return followedIdsCache;
	try {
		const data = await apiGet("/api/follows/list?user_id=" + currentUser.id +
			"&type=following&requester_id=" + currentUser.id);
		followedIdsCache = new Set((data || []).map(f => f.followee_id).filter(id => id));
		followedIdsCacheTime = now;
	} catch {
		followedIdsCache = new Set();
	}
	return followedIdsCache;
}

/* ===== 我的置顶帖 =====
   置顶只影响「@某人」视图：后端会把置顶帖排在最前并标记 pinned / pinOrder。
   普通信息流不显示置顶标记；帖子的 + 菜单只负责置顶、取消置顶和上移/下移排序。 */
let myPinnedIds = [];
let myPinnedIdsOwner = null;
let myPinnedIdsPromise = null;

function resetMyPinnedIds() {
	myPinnedIds = [];
	myPinnedIdsOwner = null;
	myPinnedIdsPromise = null;
}

async function loadMyPinnedIds(force = false) {
	if (!currentUser) {
		resetMyPinnedIds();
		return [];
	}
	const uid = Number(currentUser.id);
	if (!force && myPinnedIdsOwner === uid && Array.isArray(myPinnedIds)) return myPinnedIds;
	if (!force && myPinnedIdsPromise && myPinnedIdsPromise.uid === uid) return myPinnedIdsPromise.promise;
	const run = (async () => {
		try {
			const data = await apiGet("/api/pins?userId=" + uid);
			myPinnedIds = Array.isArray(data && data.postIds) ? data.postIds.map(Number)
				.filter(Number.isInteger).slice(0, 3) : [];
		} catch (e) {
			if (e && e.message === "JWT_EXPIRED") return [];
			if (myPinnedIdsOwner !== uid) myPinnedIds = [];
		}
		myPinnedIdsOwner = uid;
		return myPinnedIds;
	})();
	myPinnedIdsPromise = { uid, promise: run };
	try {
		return await run;
	} finally {
		if (myPinnedIdsPromise && myPinnedIdsPromise.promise === run) myPinnedIdsPromise = null;
	}
}

function isUserPostsView() {
	return !!postSearch && postSearch.startsWith("@") && postSearch.slice(1).trim().length > 0;
}

function closePostMenus() {
	document.querySelectorAll(".postMenuPopover.show").forEach(el => el.classList.remove("show"));
}

function postMenuPinHtml(postId) {
	const id = Number(postId);
	const idx = myPinnedIds.indexOf(id);
	if (idx === -1) {
		if (myPinnedIds.length >= 3) {
			return '<button type="button" data-pin-action="limit" disabled>' + t("pin_limit_reached") + '</button>';
		}
		return '<button type="button" data-pin-action="pin" data-pin-id="' + id + '">' + t("pin_post") + '</button>';
	}
	let html = '<button type="button" data-pin-action="unpin" data-pin-id="' + id + '">' + t("unpin_post") + '</button>';
	if (myPinnedIds.length > 1) {
		if (idx > 0) html += '<button type="button" data-pin-action="up" data-pin-id="' + id + '">' + t("pin_move_up") + '</button>';
		if (idx < myPinnedIds.length - 1) html += '<button type="button" data-pin-action="down" data-pin-id="' + id + '">' + t("pin_move_down") + '</button>';
	}
	return html;
}

async function handlePinMenuAction(ev, btn, postId, pop) {
	ev.stopPropagation();
	const action = btn.dataset.pinAction;
	if (!action || action === "limit" || btn.disabled) return;
	const id = Number(postId);
	const currentIdx = myPinnedIds.indexOf(id);
	const next = myPinnedIds.slice();
	if (action === "pin") {
		if (next.length >= 3) return showCoinMsg(t("pin_limit_reached"));
		next.push(id);
	} else if (action === "unpin") {
		if (currentIdx < 0) return;
		next.splice(currentIdx, 1);
	} else if (action === "up") {
		if (currentIdx <= 0) return;
		[next[currentIdx - 1], next[currentIdx]] = [next[currentIdx], next[currentIdx - 1]];
	} else if (action === "down") {
		if (currentIdx < 0 || currentIdx >= next.length - 1) return;
		[next[currentIdx + 1], next[currentIdx]] = [next[currentIdx], next[currentIdx + 1]];
	} else {
		return;
	}
	btn.disabled = true;
	try {
		let data;
		if (action === "pin" || action === "unpin") {
			data = await apiPost("/api/pins/toggle", { postId: id });
		} else {
			data = await apiPut("/api/pins/order", { postIds: next });
		}
		myPinnedIds = Array.isArray(data && data.postIds) ? data.postIds.map(Number).filter(Number.isInteger)
			.slice(0, 3) : next;
		myPinnedIdsOwner = Number(currentUser.id);
		if (pop) pop.classList.remove("show");
		showCoinMsg(t(action === "pin" ? "pin_success" : action === "unpin" ? "unpin_success" : "pin_order_success"));
		if (isUserPostsView() && currentPage === "main") {
			await loadPosts(postPage);
		}
	} catch (e) {
		if (e && e.message === "JWT_EXPIRED") return;
		const msg = e && e.message ? e.message : "";
		if (/at most 3/i.test(msg)) showCoinMsg(t("pin_limit_reached"));
		else if (/only pin your own posts/i.test(msg)) showCoinMsg(t("pin_only_own"));
		else showCoinMsg(t("pin_failed") + (msg ? "：" + msg : ""));
		myPinnedIdsOwner = null;
		loadMyPinnedIds(true);
	} finally {
		if (btn.isConnected) btn.disabled = false;
	}
}

async function togglePostMenu(ev, btn, postId, authorId) {
	ev.stopPropagation();
	const wrap = btn.closest(".postMenuWrap");
	const pop = wrap ? wrap.querySelector(".postMenuPopover") : null;
	if (!pop) return;
	const opening = !pop.classList.contains("show");
	closePostMenus();
	if (!opening) return;
	pop.classList.add("show");
	const own = !!currentUser && Number(authorId) === Number(currentUser.id);
	const slot = pop.querySelector(".postMenuPinSlot");
	const copyBtn = pop.querySelector("[data-copy]");
	if (copyBtn) {
		copyBtn.onclick = e => {
			e.stopPropagation();
			const url = location.href.split("?")[0] + "?pid=" + copyBtn.dataset.copy;
			if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).catch(() => {});
			showCoinMsg(t("copied_link_msg"));
			pop.classList.remove("show");
		};
	}
	if (slot) slot.innerHTML = "";
	if (own) {
		await loadMyPinnedIds();
		if (slot) slot.innerHTML = postMenuPinHtml(postId);
		pop.querySelectorAll("[data-pin-action]").forEach(pinBtn => {
			pinBtn.onclick = e => handlePinMenuAction(e, pinBtn, postId, pop);
		});
	}
}

const notice = $("notice");
const toggleBtn = $("toggleNoticeBtn");
const mobileSideBtn = $("mobileSideBtn");
const sidePanels = $("sidePanels");
const sideBackdrop = $("sideBackdrop");

function syncMobilePanels() {
	const isMobile = window.innerWidth <= 800;
	const dense = postLayout === "dense";
	if (isMobile && !guestMode) {
		if (mobileSideBtn) mobileSideBtn.style.display = "flex";
	} else {
		if (mobileSideBtn) mobileSideBtn.style.display = "none";
	}
	sidePanels?.classList.remove("mobile-open");
	sideBackdrop?.classList.remove("show");
	document.body.classList.toggle("denseFeed", dense);
	const tagBar = $("postTagBar");
	if (tagBar) tagBar.style.display = dense ? "none" : "";
}
if (mobileSideBtn) {
	mobileSideBtn.onclick = () => {
		const open = sidePanels?.classList.toggle("mobile-open");
		sideBackdrop?.classList.toggle("show", !!open);
	};
}
if (sideBackdrop) {
	sideBackdrop.onclick = () => {
		sidePanels?.classList.remove("mobile-open");
		sideBackdrop.classList.remove("show");
	};
}
window.addEventListener("resize", syncMobilePanels);
syncMobilePanels();
if (toggleBtn) {
	toggleBtn.onclick = () => {
		notice.classList.toggle("collapsed");
		notice.classList.toggle("open");
		if (notice.classList.contains("collapsed")) {
			toggleBtn.innerHTML = "<b>></b>";
		} else {
			toggleBtn.innerHTML = "<b><</b>";
		}
		toggleBtn.style.right = "8px";
	};
}
// 一次刷新只发一个请求：帖子 + 评论 + 统计 + 在线 + 公告都由 /api/feed 返回
async function fetchFeed(page, perPage) {
	let q = `?page=${page}&perPage=${perPage}`;
	if (currentUser) q += "&userId=" + currentUser.id;
	if (activePostTag && activePostTag !== "全部" && activePostTag !== "其它" && activePostTag !== "关注") q +=
		"&tag=" + encodeURIComponent(activePostTag);
	if (postSearch) q += "&search=" + encodeURIComponent(postSearch);
	if (activePostDay) q += "&day=" + activePostDay + "&tz=" + (-new Date().getTimezoneOffset());
	return apiGet("/api/feed" + q);
}

// 首页刷新：点一次立刻清空并显示加载中，同时拦住重复点击
let feedLoading = false;
async function loadFeedPage(page = 1) {
	if (feedLoading) return;
	feedLoading = true;
	const box = $("posts");
	if (box) {
		box.innerHTML =
			'<p style="text-align:center;color:var(--sub);margin-top:20px;">' + t("loading") + "</p>";
	}
	try {
		await doLoadFeed(page);
	} finally {
		feedLoading = false;
	}
}

async function doLoadFeed(page) {
	const perPage = guestMode ? 4 : getPostsPerPage();
	let feed = null;
	try {
		feed = await fetchFeed(page, perPage);
	} catch (e) {
		console.error("feed 失败，退回逐个请求", e);
	}
	if (!feed || !Array.isArray(feed.posts)) {
		await loadPosts(page);
		loadStats();
		loadOnlineUsers();
		loadAnnouncements();
		return;
	}
	// 先把 feed 里的数据塞进各自缓存，后面的 loadStats/loadOnlineUsers 就不会再发请求
	if (feed.stats) statsCache = {
		data: feed.stats,
		time: Date.now()
	};
	if (Array.isArray(feed.online)) {
		onlineUsersCache = feed.online;
		onlineUsersCacheTime = Date.now();
	}
	await loadPosts(page, $("posts"), feed);
	loadStats();
	loadOnlineUsers();
	loadAnnouncements(feed.announcements);
	if (feed.unread) {
		applyNotificationBadge(feed.unread.notifications, feed.unread.chat);
		lastNotifRefresh = Date.now();
	} else {
		refreshNotificationBadge();
	}
	startPresence();
}

async function loadPosts(page = 1, container = $("posts"), prefetched = null) {
	if (guestMode) page = 1;
	const token = ++currentLoadToken;
	const perPage = guestMode ? 4 : getPostsPerPage();
	container.innerHTML =
		"<p style='text-align:center;color:var(--sub);margin-top:20px;'>Loading...</p>";
	try {
		postPage = page;
		renderPager();
		const pageData = prefetched ? {
			posts: prefetched.posts || [],
			count: prefetched.count || 0
		} : await fetchPostPage(page, perPage);
		totalPostCount = pageData.count || 0;
		renderPager();
		if (token !== currentLoadToken) return;
		let posts = pageData.posts || [];
		if (activePostTag === "其它") {
			posts = posts.filter(p => !p.tag || ![...defaultTags, "公告"].includes(p.tag));
		}
		container.innerHTML = "";
		if (!posts.length) {
			container.innerHTML =
				"<p style='text-align:center;color:var(--sub);margin-top:20px;'>" + t(
					"post_no_posts") + "</p>";
			return;
		}
		const postIds = posts.map(p => p.id);
		if (token !== currentLoadToken) return;
		const likeCounts = {
			likes: {},
			dislikes: {}
		};
		const userVoteMap = {};
		for (const p of posts) {
			likeCounts.likes[p.id] = p.likes || 0;
			likeCounts.dislikes[p.id] = p.dislikes || 0;
			if (p.userVote) userVoteMap[p.id] = p.userVote;
		}
		for (let i = 0; i < posts.length; i++) {
			let p = posts[i];
			if (token !== currentLoadToken) return;
			const postDiv = document.createElement("div");
			postDiv.className = "post";
			postDiv.dataset.postId = p.id;
			postDiv.dataset.authorId = p.author;
			const showPinnedMark = !!p.pinned && isUserPostsView();
			if (showPinnedMark) postDiv.classList.add("pinnedPost");
			const likeCount = likeCounts.likes[p.id] || 0;
			const dislikeCount = likeCounts.dislikes[p.id] || 0;
			const userVote = userVoteMap[p.id];
			const liked = userVote == 1;
			const disliked = userVote == -1;
			const meta = getPostMeta(p.content);
			if (meta.bg) {
				postDiv.style.setProperty("--custom-bg", meta.bg);
				postDiv.classList.add("custom-bg");
			}
			const avatar = getAvatar(p.users);
			postDiv.innerHTML =
				'<div class="postHeaderTop"><div class="userInfo">' +
				'<span class="userLink userLinkWithAvatar" data-user="' + p.author + '">' +
				'<img class="avatar" src="' + avatar +
				'" onerror="this.onerror=null;this.src=\'assets/img/head.svg\'">' +
				escapeHtml(getDisplayName(p.users)) +
				'<span class="userLevel">' + getUserLevel(userLevelCoins(p.users)) + '</span>' +
				'<span>' + getRoleBadge(p.users) + '</span>' +
				'</span>' +
				'<span class="time">' + new Date(p.time).toLocaleString() + '</span>' +
				'</div>' +
				'<div class="postHeaderActions">' +
				(guestMode ? '' :
					'<div class="postMenuWrap"><button class="postMenuBtn" type="button" data-post-menu="' + p.id +
					'" aria-label="' + escapeAttr(t("post_more")) + '" title="' + escapeAttr(t("post_more")) + '">+</button>' +
					'<div class="postMenuPopover"><div class="postMenuPinSlot"></div><button type="button" data-copy="' + p.id +
					'">' + t("post_share") + '</button></div></div>') +
				'</div>' +
				'</div>' +
				'<div class="postTags">' +
				(showPinnedMark ? '<span class="pinnedBadge">' + t("pinned_badge", (Number(p.pinOrder) || 0) + 1) + '</span>' : "") +
				(p.tag ? `<span class="postTag" data-tag="${p.tag}">${p.tag}</span>` : "") +
				'</div>' +
				'<div class="postContent"></div>' +
				(guestMode ? '' :
					'<div class="postActions">' +
					'<div class="voteGroup">' +
					'<span class="like ' + (liked ? "liked" : "") + '" data-id="' + p.id + '">' +
					'<svg viewBox="0 0 24 24" class="voteIcon"><path d="M12 21s-6.7-4.35-9.33-8A5.4 5.4 0 0 1 12 4.2A5.4 5.4 0 0 1 21.33 13C18.7 16.65 12 21 12 21z"/></svg> ' +
					'<span class="voteNum">' + likeCount + '</span>' +
					'</span>' +
					'<span class="dislike ' + (disliked ? "disliked" : "") + '" data-dislike="' + p
					.id +
					'">' +
					'<svg viewBox="0 0 24 24" class="voteIcon"><path d="M12 21l-8-8h5V3h6v10h5l-8 8z"/></svg> ' +
					'<span class="voteNum">' + dislikeCount + '</span>' +
					'</span>' +
					'</div>' +
					'<div class="voteWhoRow">' +
					'<span class="voteWhoLink" data-vote-list="like" data-post="' + p.id +
					'">' + t("post_likers") + '</span>' +
					'<span class="voteWhoLink" data-vote-list="dislike" data-post="' + p.id +
					'">' + t("post_dislikers") + '</span>' +
					'</div>' +
					(currentUser && (p.author === currentUser.id || (isAdmin(currentUser) && !p.users
							?.role?.includes?.('owner'))) ? '<button data-del="' + p.id +
						'">' + t("post_delete") + '</button>' : "") +
					'</div>') +
				(guestMode ? '' : '<div class="commentRow"><input data-input="' + p.id +
					'" data-mention-input="1" placeholder="' + t("post_comment_ph") + '">' +
					'<button class="emojiBtn commentEmojiBtn" data-emoji-target="' + p.id +
					'" type="button" title="表情"><img src="emojis/happy.svg" style="width:18px;height:18px;display:block;pointer-events:none;"></button>' +
					'<button data-comment="' + p.id + '">' + t("post_send") + '</button></div>') +
				'<div class="commentList"></div>';
			container.appendChild(postDiv);
			postDiv.style.opacity = "0";
			postDiv.classList.add("postEnter");
			postDiv.style.animationDelay = `${i*45}ms`;
			requestAnimationFrame(() => postDiv.style.opacity = "1");
			const bodyBox = postDiv.querySelector(".postContent");
			if (meta.warn) {
				bodyBox.innerHTML =
					'<div class="postWarnGate">' +
					'<div class="warnMsg"></div>' +
					'<button type="button" class="revealWarnBtn">' + t("post_show_content") +
					'</button>' +
					'</div>';
				bodyBox.querySelector(".warnMsg").textContent = meta.warnText || t("warn_default");
				bodyBox.querySelector(".revealWarnBtn").onclick = () => {
					renderPostBody(bodyBox, p.content, p);
				};
			} else {
				renderPostBody(bodyBox, p.content, p);
			}
			if (!guestMode) {
				postDiv.querySelectorAll("[data-vote-list]").forEach(el => {
					el.onclick = () => openVotePeople(p.id, el.dataset.voteList);
				});
				postDiv.querySelector(".like").onclick = () => likePost(p.id, postDiv);
				postDiv.querySelector(".dislike").onclick = () => dislikePost(p.id, postDiv);
				const postTagEl = postDiv.querySelector(".postTag");
				if (postTagEl) postTagEl.onclick = e => {
					e.stopPropagation();
					activePostTag = postTagEl.dataset.tag;
					postSearch = "";
					$("postSearch").value = "";
					renderPostFilters();
					syncUrlFromQuery();
					loadStats();
					loadPosts(1);
				};
				const delBtn = postDiv.querySelector("[data-del]");
				if (delBtn) delBtn.onclick = () => deletePost(p.id);
				const postMenuBtn = postDiv.querySelector(".postMenuBtn");
				if (postMenuBtn) postMenuBtn.onclick = e => togglePostMenu(e, postMenuBtn, p.id, p.author);
				let commentSending = false;
				const submit = async () => {
					if (commentSending) return;
					const input = postDiv.querySelector("[data-input]");
					const text = input?.value.trim();
					if (!text) return;
					const btn = postDiv.querySelector("[data-comment]");
					commentSending = true;
					setBtnBusy(btn, true);
					try {
						await addComment(p.id, text, p.author);
					} finally {
						commentSending = false;
						if (btn && btn.isConnected) setBtnBusy(btn, false);
					}
				};
				postDiv.querySelector("[data-comment]").onclick = submit;
				postDiv.querySelector("[data-input]")?.addEventListener("keydown", e => e.key ===
					"Enter" && submit());
			}
			postDiv.querySelector(".userLink").onclick = () => viewUser(p.author);
		}
		if (token !== currentLoadToken) return;
		let allComments = [];
		if (prefetched && Array.isArray(prefetched.comments)) {
			allComments = prefetched.comments;
		} else {
			try {
				allComments = await apiPost("/api/comments/batch", {
					postIds
				}) || [];
			} catch {
				allComments = [];
			}
		}
		if (token !== currentLoadToken) return;
		const commentsByPost = {};
		for (const c of (allComments || [])) {
			if (!commentsByPost[c.postid]) commentsByPost[c.postid] = [];
			commentsByPost[c.postid].push(c);
		}
		for (const p of posts) {
			const commentList = document.querySelector(`[data-post-id="${p.id}"] .commentList`);
			if (commentList) renderComments(p.id, commentList, commentsByPost[p.id] || [], p.author);
		}
	} catch (e) {
		console.error(e);
		modalText(t("modal_load_fail") + "：" + e.message);
	}
}
