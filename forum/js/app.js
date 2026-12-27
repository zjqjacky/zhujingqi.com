// Apply the persisted UI language to the static DOM once at startup,
// before the init IIFE below decides which page to show.
refreshUILanguage(true);

(async () => {
	// 复用 index.html 里静态输出的首屏遮罩，避免登录页先闪一下
	let mask = window.__bootMask;
	if (!mask) {
		mask = document.createElement("div");
		mask.className = "loadingMask";
		mask.innerHTML = `
						<div class="loadingBox">
							<div class="loadingLogo">
								<img src="icon.svg" alt="">
								<span>` + t("login_title") + `</span>
							</div>
							<div class="loadingText">Loading<span class="dot dot1">.</span><span class="dot dot2">.</span><span class="dot dot3">.</span></div>
						</div>
					`;
		document.body.appendChild(mask);
	}
	const bootTitle = $("bootTitle");
	if (bootTitle) bootTitle.textContent = t("login_title");
	try {
		if (autoId && localStorage.getItem("token")) {
			let data;
			try {
				const refreshRes = await fetch(API_BASE + "/api/auth/refresh", {
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						"Authorization": "Bearer " + localStorage.getItem("token")
					}
				});
				if (refreshRes.ok) {
					const refreshed = await refreshRes.json().catch(() => null);
					if (refreshed && refreshed.token) localStorage.setItem("token", refreshed.token);
				} else {
					throw new Error("REFRESH_FAILED");
				}
				data = await apiGet("/api/users/" + autoId);
			} catch {
				data = null;
			}
			if (data) {
				currentUser = data;
				if (typeof loadMyPinnedIds === "function") loadMyPinnedIds();
				if (data.name) localStorage.setItem("forumName_" + data.id, data.name);
				if (data.avatar) localStorage.setItem("forumAvatar", data.avatar);
				$("nav").classList.remove("hidden");
				const initialPid = getUrlParam("pid");
				const initialUid = getUrlParam("uid");
				const initialQ = getUrlParam("q");
				const initialD = getUrlParam("d");
				const initialHashPage = getHashPage();
				if (initialPid) {
					openSinglePost(Number(initialPid)).catch(() => { modal(t("post_not_found")); show("main"); });
				} else if (initialUid) {
					viewUser(Number(initialUid));
				} else if (initialHashPage && openHashPage(initialHashPage)) {
					// /forum/#editor、/forum/#discover 等直接打开对应页面
				} else {
					show("main");
					if (initialQ) {
						applyQuery(initialQ);
					} else {
						renderPostFilters();
					}
					if (initialD) {
						activePostDay = initialD;
						renderPostFilters();
					}
					syncUrlFromQuery();
					syncLayoutBtn();
					syncLayoutMode();
					loadFeedPage(1);
				}
				return;
			}
		}
		const guestPid = getUrlParam("pid");
		const guestUid = getUrlParam("uid");
		const guestQ = getUrlParam("q");
		const guestD = getUrlParam("d");
		const guestHashPage = !guestPid && !guestUid ? getHashPage() : null;
		localStorage.removeItem("loginUser");
		localStorage.removeItem("token");
		hideLoggedFeatures();
		$("nav").classList.remove("hidden");
		if (guestHashPage && guestHashPage !== "welcomePage" && guestHashPage !== "registerPage") {
			if (guestHashPage === "discoverPage") {
				openHashPage(guestHashPage);
			} else {
				// 访客打开需要登录的页面：先登录，地址里的 hash 保留，登录后继续跳转
				const wantedHash = location.hash;
				show("welcomePage");
				history.replaceState(null, "", location.pathname + wantedHash);
			}
		} else if (guestHashPage) {
			openHashPage(guestHashPage);
		} else {
			show("main");
			if (guestQ) applyQuery(guestQ);
			else renderPostFilters();
			syncLayoutMode();
			syncLayoutBtn();
			syncUrlFromQuery();
			loadPosts(1);
			if (guestPid) {
				const pid = Number(guestPid);
				if (!isNaN(pid)) openSinglePost(pid).catch(() => { modal(t("post_not_found")); show("main"); });
			} else if (guestUid) {
				const userId = Number(guestUid);
				if (!isNaN(userId)) viewUser(userId);
			}
		}
	} finally {
		mask.dataset.done = "1";
		mask.classList.add("fadeOut");
		setTimeout(() => mask.remove(), 300);
	}
})();
const updateTopFade = el => {
	if (!el) return;
	const on = el.scrollTop > 8;
	const mask = on ?
		"linear-gradient(to bottom, transparent 0, #000 44px, #000 calc(100% - 44px), transparent 100%)" :
		"linear-gradient(to bottom, #000 0, #000 calc(100% - 44px), transparent 100%)";
	el.style.WebkitMaskImage = mask;
	el.style.maskImage = mask;
};
const attachTopFade = el => {
	if (!el) return;
	el.addEventListener("scroll", () => updateTopFade(el), { passive: true });
	updateTopFade(el);
};
attachTopFade($("posts"));
attachTopFade($("userPosts"));
document.addEventListener("contextmenu", e => e.preventDefault());
