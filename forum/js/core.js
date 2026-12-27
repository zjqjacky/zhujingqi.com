const $ = id => document.getElementById(id);
let currentUser = null;
let guestMode = false;

/** 提交中状态：按钮转圈 + 禁用，避免请求期间被重复点击 */
function setBtnBusy(btn, busy) {
	if (!btn) return;
	btn.classList.toggle("btn-loading", !!busy);
	btn.disabled = !!busy;
}
function getDisplayName(u) {
	if (!u) return typeof t === "function" ? t("post_unknown") : "";
	return u.nickname || u.name || (typeof t === "function" ? t("post_unknown") : "");
}
function getAccountName(u) {
	return u && u.name ? u.name : "";
}
const NICKNAME_MAX_WIDTH = 20;
const NICKNAME_WIDE_RE = /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6]/;
function nicknameWidth(s) {
	let w = 0;
	for (const ch of String(s || "")) w += NICKNAME_WIDE_RE.test(ch) ? 2 : 1;
	return w;
}
function truncateNickname(s) {
	let w = 0,
		out = "";
	for (const ch of String(s || "")) {
		const cw = NICKNAME_WIDE_RE.test(ch) ? 2 : 1;
		if (w + cw > NICKNAME_MAX_WIDTH) break;
		w += cw;
		out += ch;
	}
	return out;
}
function bindNicknameLimit(el) {
	if (!el || el._nickBound) return;
	el._nickBound = true;
	el.addEventListener("input", e => {
		if (e.isComposing) return;
		const v = truncateNickname(el.value);
		if (v !== el.value) el.value = v;
	});
}
function hideLoggedFeatures() {
	guestMode = true;
	if ($("loginTopBtn")) $("loginTopBtn").style.display = "";
	const lr = $("logoRow");
	if (lr) {
		const sb = lr.querySelector("#searchBall");
		if (sb) sb.style.display = "none";
		const om = lr.querySelector("#onlineMini");
		if (om) om.style.display = "none";
		const nb = lr.querySelector("#notifBtn");
		if (nb) nb.style.display = "none";
	}
	if ($("notice")) $("notice").style.display = "none";
	if ($("announceBar")) $("announceBar").style.display = "none";
	if ($("fortuneBox")) $("fortuneBox").style.display = "none";
	if ($("mobileSideBtn")) $("mobileSideBtn").style.display = "none";
}
function showLoggedFeatures() {
	guestMode = false;
	if ($("loginTopBtn")) $("loginTopBtn").style.display = "none";
	const lr = $("logoRow");
	if (lr) {
		const sb = lr.querySelector("#searchBall");
		if (sb) sb.style.display = "";
		const om = lr.querySelector("#onlineMini");
		if (om) om.style.display = "";
		const nb = lr.querySelector("#notifBtn");
		if (nb) nb.style.display = "";
	}
	if ($("notice")) $("notice").style.display = "";
	if ($("announceBar")) $("announceBar").style.display = "";
	if ($("fortuneBox")) $("fortuneBox").style.display = "";
	if (typeof syncMobilePanels === "function") syncMobilePanels();
}
function enterGuestMode() {
	hideLoggedFeatures();
	$("nav").classList.remove("hidden");
	show("main");
	renderPostFilters();
	syncLayoutMode();
	syncLayoutBtn();
	syncUrlFromQuery();
	loadFeedPage(1);
}
let currentPage = "main";
const defaultTags = ["学习", "日常", "搞笑", "提问"];
const defaultTagKeys = {
	"学习": "tag_study",
	"日常": "tag_daily",
	"搞笑": "tag_funny",
	"提问": "tag_question"
};
let selectedTags = [];
let postLayout = localStorage.getItem("postLayout") || "list";

function getThemePref() {
	const v = localStorage.getItem("theme");
	return v === "dark" || v === "light" ? v : "sys";
}
function applyTheme(pref) {
	const p = pref || getThemePref();
	const dark = p === "dark" || (p === "sys" && window.matchMedia && matchMedia(
		"(prefers-color-scheme: dark)").matches);
	document.body.classList.toggle("dark", dark);
}
if (window.matchMedia) {
	matchMedia("(prefers-color-scheme: dark)").addEventListener("change", e => {
		if (getThemePref() === "sys") document.body.classList.toggle("dark", e.matches);
	});
}

/* ===== 圣诞配色（xmas.css）=====
   12 月 1 日–31 日自动生效，其余时间回到普通配色。
   判定结果只落在 body.xmas 上，而 xmas.css 的所有规则都以它为前提，
   所以文件虽然常驻加载，平月不会产生任何渲染效果。
   偏好存 localStorage["xmas"]：
     "on"   → 强制开启（任何月份都生效，方便在控制台提前验收）
     "off"  → 本次圣诞季关闭；离开 12 月自动清除，避免影响下一年
     未设置 → 跟随日期
   注意：index.html 的内联脚本里有一份等价判定，负责首帧（防闪色），
   改动这里的规则时必须同步改那边。 */
function inXmasWindow() {
	return new Date().getMonth() === 11; // 12 月
}

function getXmasPref() {
	try {
		const v = localStorage.getItem("xmas");
		if (v === "off" && !inXmasWindow()) {
			localStorage.removeItem("xmas"); // "off" 只对当年 12 月有效
			return "auto";
		}
		return v === "on" || v === "off" ? v : "auto";
	} catch (e) {
		return "auto";
	}
}

function xmasActive() {
	const p = getXmasPref();
	if (p === "on") return true;
	if (p === "off") return false;
	return inXmasWindow();
}

function applyXmas(force) {
	const on = typeof force === "boolean" ? force : xmasActive();
	document.body.classList.toggle("xmas", on);
	// favicon：CSS 管不到 <link rel=icon>，只能改 href
	const icon = document.querySelector('link[rel="icon"]');
	if (icon) {
		if (!icon.dataset.origHref) icon.dataset.origHref = icon.getAttribute("href") || "icon.svg";
		icon.setAttribute("href", on ? "xmas_icon.svg" : icon.dataset.origHref);
	}
	// 兜底：Firefox 对 img{content:url()} 支持不完整，这里直接改 src。
	// 若 xmas_icon.svg 缺失（例如还没上传），回落到原图标并记住失败，避免反复请求。
	document.querySelectorAll('img[src="icon.svg"], img[src="xmas_icon.svg"]').forEach(img => {
		const next = on ? "xmas_icon.svg" : "icon.svg";
		if (img.dataset.xmasFailed || img.getAttribute("src") === next) return;
		img.onerror = () => {
			img.dataset.xmasFailed = "1";
			img.onerror = null;
			img.src = "icon.svg";
		};
		img.src = next;
	});
}
applyXmas();

function syncLayoutBtn() {
	const btn = $("layoutBtn");
	if (!btn) return;
	btn.textContent = postLayout === "dense" ? t("layout_normal") : t("layout_dense");
}
renderLangSelect(document.getElementById("langSelect"));
renderLangSelect(document.getElementById("langSelectReg"));
document.title = PAGE_TITLE_TRANS[currentLang] || PAGE_TITLE_TRANS.zh;

function getPostsPerPage() {
	return postLayout === "dense" ? 8 : 4;
}
let postPage = 1;
let postTotalPages = 1;
let postPages = [];
let totalPostCount = 0;
let currentLoadToken = 0;
let statsCache = {
	data: null,
	time: 0
};
const STATS_TTL = 10 * 60 * 1000;
const POST_BG_COST = 15;
const POST_BG_OPTIONS = [
	"#ffeaea",
	"#fff0ea",
	"#fff5ea",
	"#fffbea",
	"#f9ffe9",
	"#eefeea",
	"#eafef3",
	"#eafcff",
	"#eaf4ff",
	"#eef0ff",
	"#f3eaff",
	"#f9eaff"
];
let selectedPostBg = "";
let postSearch = "";
let activePostTag = "全部";
let activePostDay = "";
const filterTags = [
	"全部",
	"关注",
	"公告",
	...defaultTags,
	"其它"
];
let searchTimer = null;

function renderTagBar() {
	const bar = $("tagBar");
	bar.innerHTML = "";
	selectedTags = [];
	function makeTagChip(value, display) {
		const span = document.createElement("span");
		span.className = "tag";
		span.innerText = display;
		span.onclick = () => {
			// 单选：再次点击已选中的标签即取消选择
			const isActive = span.classList.contains("active");
			bar.querySelectorAll(".tag").forEach(tagEl => {
				tagEl.classList.remove("active");
				tagEl.setAttribute("aria-pressed", "false");
			});
			if (isActive) {
				selectedTags = [];
			} else {
				span.classList.add("active");
				span.setAttribute("aria-pressed", "true");
				selectedTags = [value];
			}
		};
		span.setAttribute("role", "button");
		span.setAttribute("tabindex", "0");
		span.setAttribute("aria-pressed", "false");
		span.onkeydown = (e) => {
			if (e.key === "Enter" || e.key === " ") {
				e.preventDefault();
				span.click();
			}
		};
		bar.appendChild(span);
	}
	for (let tag of defaultTags) {
		makeTagChip(tag, t(defaultTagKeys[tag] || tag));
	}
}

function syncLayoutMode() {
	$("posts").classList.toggle("denseLayout", postLayout === "dense");
}
async function loadStats(force = false) {
	const now = Date.now();
	if (!force && statsCache.data && now - statsCache.time < STATS_TTL) {
		const d = statsCache.data;
		if ($("totalUsers")) $("totalUsers").textContent = d.userCount || 0;
		if ($("totalPosts")) $("totalPosts").textContent = d.postCount || 0;
		if ($("statsBox")) {
			$("statsBox").innerHTML = `
							<summary id="statsTitle">` + t("stats_title") + `</summary>
							` + t("stats_users") + `：${d.userCount || 0}<br>
							` + t("stats_posts") + `：${d.postCount || 0}<br>
							` + t("stats_comments") + `：${d.commentCount || 0}<br>
						`;
		}
		totalPostCount = d.postCount || 0;
		renderPager();
		return;
	}
	try {
		const stats = await apiGet("/api/stats");
		statsCache = {
			data: stats,
			time: Date.now()
		};
		const {
			userCount,
			postCount,
			commentCount
		} = stats;
		if ($("totalUsers")) $("totalUsers").textContent = userCount || 0;
		if ($("totalPosts")) $("totalPosts").textContent = postCount || 0;
		if ($("statsBox")) {
			$("statsBox").innerHTML = `
							<summary id="statsTitle">` + t("stats_title") + `</summary>
							` + t("stats_users") + `：${userCount || 0}<br>
							` + t("stats_posts") + `：${postCount || 0}<br>
							` + t("stats_comments") + `：${commentCount || 0}<br>
						`;
		}
		totalPostCount = postCount || 0;
		renderPager();
	} catch (e) {
		if ($("totalUsers")) $("totalUsers").textContent = "—";
		if ($("totalPosts")) $("totalPosts").textContent = "—";
		console.error(e);
	}
}

const PAGE_ORDER = ["welcomePage", "registerPage", "main", "editorPage", "userListPage", "discoverPage",
	"profilePage", "postPage"
];

/* ===== Hash 深链 =====
   独立页面各用一个 hash 直接打开，例如 /forum/#editor、/forum/#discover。
   首页（?q=/?d=）、个人主页（?uid=）、单帖（?pid=）继续走查询参数，
   不参与 hash 路由，避免覆盖它们自己的地址。 */
const HASH_PAGES = {
	"#editor": "editorPage",
	"#discover": "discoverPage",
	"#rank": "userListPage",
	"#ranking": "userListPage",
	"#users": "userListPage",
	"#login": "welcomePage",
	"#register": "registerPage"
};
const PAGE_HASHES = {
	editorPage: "#editor",
	discoverPage: "#discover",
	userListPage: "#rank",
	welcomePage: "#login",
	registerPage: "#register"
};
function getHashPage(hash) {
	const key = String(hash == null ? location.hash : hash).toLowerCase();
	if (!key || key === "#") return null;
	return HASH_PAGES[key.startsWith("#") ? key : "#" + key] || null;
}
/** 打开 hash 对应的页面，并完成该页面原本由导航按钮负责的初始化。 */
function openHashPage(page) {
	if (!page) return false;
	if (page === "editorPage") {
		if (!currentUser) {
			show("welcomePage");
			return true;
		}
		show("editorPage");
		setActive("editorBtn");
		renderTagBar();
	} else if (page === "discoverPage") {
		show("discoverPage");
		setActive("discoverBtn");
	} else if (page === "userListPage") {
		if (!currentUser) {
			show("welcomePage");
			return true;
		}
		show("userListPage");
		loadNewUsers();
		setupRankToggle();
		loadUserList();
		setActive("showUsersBtn");
	} else if (page === "welcomePage" || page === "registerPage") {
		show(page);
	} else {
		return false;
	}
	return true;
}

function show(p) {
	const prev = currentPage;
	currentPage = p;
	let slide = "";
	if (prev && prev !== p) {
		const pi = PAGE_ORDER.indexOf(prev);
		const ci = PAGE_ORDER.indexOf(p);
		if (pi !== -1 && ci !== -1) slide = ci > pi ? "page-slide-right" : "page-slide-left";
	}
	PAGE_ORDER.forEach(id => {
		const el = $(id);
		if (id === p) {
			el.classList.remove("hidden");
			if (slide) {
				el.classList.remove("page-slide-right", "page-slide-left");
				void el.offsetWidth;
				el.classList.add(slide);
				setTimeout(() => el.classList.remove("page-slide-right", "page-slide-left"),
					300);
			}
		} else if (id === prev && slide) {
			// 立即隐藏旧页面，避免灰色遮罩覆盖新页面
			el.classList.add("hidden");
		} else {
			el.classList.add("hidden");
		}
	});
	// 登录/注册页隐藏底部导航栏，其他页面显示（已登录或访客模式下）
	const isAuthPage = p === "welcomePage" || p === "registerPage";
	if ($("nav")) $("nav").classList.toggle("hidden", isAuthPage);
	// profilePage / postPage 的 ?uid= / ?pid= 由 viewUser / openSinglePost 自己维护
	if (p !== "profilePage" && p !== "postPage") {
		history.replaceState(null, "", location.pathname + (PAGE_HASHES[p] || ""));
	}
}
window.show = show;

window.addEventListener("hashchange", () => {
	const page = getHashPage();
	if (!page) return;
	// 访客点开需要登录的 hash：回到登录页，但保留他想要的地址，登录后继续跳转
	if (guestMode && page !== "discoverPage" && page !== "welcomePage" && page !== "registerPage") {
		const wantedHash = location.hash;
		show("welcomePage");
		history.replaceState(null, "", location.pathname + wantedHash);
		return;
	}
	if (page === currentPage) return;
	openHashPage(page);
});

function refreshUILanguage(skipReload = false) {
	document.title = PAGE_TITLE_TRANS[currentLang] || PAGE_TITLE_TRANS.zh;
	const setT = (id, val) => {
		const el = document.getElementById(id);
		if (el) el.textContent = val;
	};
	const setPH = (id, val) => {
		const el = document.getElementById(id);
		if (el) el.placeholder = val;
	};
	const setH = (id, val) => {
		const el = document.getElementById(id);
		if (el) el.innerHTML = val;
	};
setT("welcomeTitle", t("login_title"));
	setPH("loginUser", t("login_username"));
	setPH("loginPass", t("login_password"));
	setT("loginBtn", t("login_btn"));
	setT("guestBtn", t("guest_btn"));
	setT("goRegister", t("go_register"));
	setT("backLogin", t("go_login"));
	setT("regTitle", t("reg_title"));
	setPH("regUser", t("reg_username"));
	setPH("regNickname", t("reg_nickname_ph"));
	setPH("regPass", t("reg_password"));
	setPH("regPass2", t("reg_password2"));
	setT("registerBtn", t("reg_btn"));
	setT("regRemember", t("reg_remember"));
	setT("agreeTermsLabel", t("reg_agree_check"));
	setT("agreeTransferLabel", t("reg_agree_transfer"));
	setT("agreeAgeLabel", t("reg_agree_age"));
	setH("accountShared", t("account_shared"));
	setT("footerForumName", t("login_title"));
	setT("mainLogoText", t("login_title"));
	setT("editorLogoText", t("editor_send"));
	setPH("postSearch", t("home_search_ph"));
	const sb = $("searchBtn");
	if (sb) sb.title = t("home_search_btn");
	const sball = $("searchBall");
	if (sball) sball.title = t("home_search_btn");
	syncLayoutBtn();
	setPH("text", t("editor_ph"));
	setT("insertImgBtn", t("editor_insert_img"));
	setT("insertMusicBtn", t("editor_insert_music"));
	setT("insertPollBtn", t("editor_insert_poll"));
	setPH("customTag", t("editor_custom_tag_ph"));
	// 撤销/重做按钮的 title 跟随语言
	const undoBtnEl = $("undoBtn"), redoBtnEl = $("redoBtn");
	if (undoBtnEl) undoBtnEl.title = t("editor_undo");
	if (redoBtnEl) redoBtnEl.title = t("editor_redo");
	// sendBtn 是纯图标按钮（箭头），图标由 CSS 绘制。
	// 这里不能 setT —— textContent 会把图标内容清掉并塞回文字。
	// 改用 aria-label 保留多语言无障碍提示。
	const sendBtnEl = $("sendBtn");
	if (sendBtnEl) sendBtnEl.setAttribute("aria-label", t("editor_send"));
	setT("randomPostBtn", t("random_post_btn"));
	setT("fortuneBtn", t("fortune_btn"));
	setT("fortuneTitle", t("fortune_title"));
	setT("fortuneGoodLabel", t("fortune_good") + "：");
	setT("fortuneBadLabel", t("fortune_bad") + "：");
	setPH("rankSearch", t("rankings_search_ph"));
	setT("rankingsLogoText", t("rankings_title"));
	setT("rankColName", t("rankings_col_name"));
	const colVal = $("rankColValue");
	if (colVal) colVal.textContent = rankMode === "followers" ? t("followers") : t("rankings_col_coins");
	setT("discoverLogoText", t("discover_title"));
	setT("noticeTitle", t("notice_title"));
	setH("noticeWelcome", t("notice_welcome"));
	const statsTitleEl = document.getElementById("statsTitle");
	if (statsTitleEl) statsTitleEl.textContent = t("stats_title");
	const ss = document.getElementById("statsBox");
	if (ss) {
		const d = statsCache.data;
		if (d) {
			ss.innerHTML = "<summary>" + t("stats_title") + "</summary>" + t("stats_users") + "：" + (d
				.userCount || 0) + "<br>" + t("stats_posts") + "：" + (d.postCount || 0) + "<br>" + t(
				"stats_comments") + "：" + (d.commentCount || 0);
		}
	}
	const sn = document.getElementById("shareNotice");
	if (sn) sn.innerHTML = t("share_forum") +
		'<br><a onclick="navigator.clipboard.writeText(location.href).then(()=>this.innerText=\'' + t(
			"copied") + '\')" style="cursor:pointer;" id="copyLinkBtn">' + t("copy_link") + '</a>';
	const sl = document.getElementById("sensitiveLabel");
	if (sl) sl.textContent = t("editor_sensitive");
	setPH("warnText", t("editor_warn_ph"));
	const bgBtn = document.getElementById("bgBuyBtn");
	if (bgBtn) bgBtn.textContent = selectedPostBg ? t("editor_bg_used") : t("editor_bg");
	if (!skipReload) {
		if (typeof renderPostFilters === "function" && currentPage === "main") renderPostFilters();
		if (typeof loadPosts === "function" && currentPage === "main") loadPosts(postPage);
		if (typeof loadUserList === "function" && currentPage === "userListPage") loadUserList();
		if (typeof loadNewUsers === "function" && currentPage === "userListPage") loadNewUsers();
		if (typeof loadOnlineUsers === "function" && currentPage === "main") loadOnlineUsers();
		if (typeof refreshNotificationBadge === "function" && currentUser) refreshNotificationBadge();
	}
	renderLangSelect(document.getElementById("langSelect"));
renderLangSelect(document.getElementById("langSelectReg"));
	setT("closeModal", t("modal_close"));
	setT("captchaBtn", t("captcha_btn"));
	setT("captchaTitle", t("captcha_modal_title"));
	setT("captchaCloseBtn", t("modal_close"));
	setT("rankToggleCoins", t("profile_coins"));
	setT("rankToggleFollowers", t("followers"));
	const nb = document.getElementById("notifBtn");
	if (nb) {
		const nl = nb.querySelector("#notifLabel");
		if (nl) nl.textContent = t("notif_title");
	}
	setT("discWebsiteDesc", t("discover_website"));
	setT("discCommunityTitle", t("discover_community"));
	const dcd = document.getElementById("discCommunityDesc");
	if (dcd) dcd.textContent = t("discover_community_desc");
	setT("discGameTitle", t("discover_game"));
	setT("discToolTitle", t("discover_tool"));
	setT("discChatDesc", t("discover_chat_desc"));
	setT("discWikiDesc", t("discover_wiki_desc"));
	setT("discRssDesc", t("settings_rss"));
	const om = document.getElementById("onlineMini");
	if (om && onlineUsersCache && onlineUsersCache.length >= 0) om.textContent = t(
		"online_label_prefix") + onlineUsersCache.length;
}
window.refreshUILanguage = refreshUILanguage;

function modal(t) {
	$("modalText").innerHTML = t;
	$("modal").classList.remove("hidden");
}
function modalText(str) {
	$("modalText").textContent = str == null ? "" : String(str);
	$("modal").classList.remove("hidden");
}
// 弹窗内联错误提示：只追加提示，不覆盖弹窗已有内容，
// 避免用户填了一半的表单（投票选项、图片/音乐链接等）被冲掉
function modalError(msg) {
	const box = $("modalText");
	if (!box) return;
	let el = box.querySelector(".modalError");
	if (!el) {
		el = document.createElement("div");
		el.className = "modalError";
		el.style.cssText = "margin-top:12px;padding:9px 11px;border-radius:8px;" +
			"background:rgba(224,64,63,.1);color:#e0403f;font-size:13px;line-height:1.6;text-align:left;";
		box.appendChild(el);
	}
	el.textContent = msg == null ? "" : String(msg);
	clearTimeout(el._hideT);
	el._hideT = setTimeout(() => { if (el && el.parentNode) el.remove(); }, 4000);
	try { el.scrollIntoView({ block: "nearest" }); } catch {}
}
function closeModalDialog() {
	$("modal").classList.add("hidden");
	document.querySelector(".modalBox").style.width = "300px";
}
$("closeModal").onclick = closeModalDialog;

// 确认弹窗：需要用户点「确定」才执行 onOk，点「取消」或关闭按钮都不执行
// hideCancel=true 时只留「确定」——弹窗本身已有右上角关闭键，取消按钮是多余的
function modalConfirm(msg, onOk, okText, hideCancel) {
	const box = $("modalText");
	if (!box) return;
	modalText("");
	const text = document.createElement("div");
	text.style.cssText = "font-size:14px;line-height:1.8;";
	text.textContent = msg == null ? "" : String(msg);
	box.appendChild(text);

	const row = document.createElement("div");
	row.style.cssText = "margin-top:18px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap;";
	const cancel = document.createElement("button");
	cancel.type = "button";
	cancel.textContent = t("confirm_cancel");
	const ok = document.createElement("button");
	ok.type = "button";
	ok.textContent = okText || t("confirm_ok");
	ok.style.background = "#e0403f";
	ok.style.color = "#fff";
	ok.style.borderColor = "#e0403f";
	if (!hideCancel) row.appendChild(cancel);
	row.appendChild(ok);
	box.appendChild(row);

	let done = false;
	const finish = () => {
		if (done) return;
		done = true;
		closeModalDialog();
	};
	cancel.onclick = finish;
	ok.onclick = async () => {
		if (done) return;
		ok.disabled = true;
		cancel.disabled = true;
		try {
			if (typeof onOk === "function") await onOk();
		} catch (e) {
			console.error(e);
		}
		finish();
	};
	// 没有取消按钮时把焦点给「确定」，回车即可确认
	if (hideCancel) ok.focus();
}
function escapeHtml(str) {
	return String(str ?? "").replace(/[&<>"']/g, c => ({
						"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
					}[c]));
				}
				const autoId = localStorage.getItem("loginUser");
function getUrlParam(name) {
	const params = new URLSearchParams(window.location.search);
	return params.get(name);
}
