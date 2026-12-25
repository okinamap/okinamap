(()=>{"use strict";
const cfg=OKINAMAP_CONFIG,spots=OKINAMAP_SPOTS||[],filterSpec=OKINAMAP_FILTERS,$=id=>document.getElementById(id);let map,markers=[],activeFilters={categories:[],areas:[],tags:{}},draftFilters=structuredClone(activeFilters),currentGroup=[],currentGroupIndex=0,userMarker=null,lastPosition=null,toastTimer,searchQuery="",sortMode="recommended";
const categoryIcons={"飲食店":'<path d="M7 3v7M4 3v4c0 2 6 2 6 0V3M7 10v11M15 3v18M15 3c5 2 5 9 0 10"/>',"カフェ":'<path d="M5 8h11v7a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h2a3 3 0 0 1 0 6h-2M8 3c-2 2 2 2 0 4M13 3c-2 2 2 2 0 4"/>',"ビーチ":'<path d="M3 15c3-4 6 4 9 0s6 4 9 0M3 20c3-4 6 4 9 0s6 4 9 0M6 11c2-5 10-7 14-3-3 0-4 1-5 3-2-2-4-2-5 0-1-2-2-3-4-3"/>',"その他":'<path d="m12 3 2.4 5 5.6.8-4 4 .9 5.7-4.9-2.7-4.9 2.7.9-5.7-4-4 5.6-.8z"/>'};
const validKey=()=>cfg.mapTilerKey&&cfg.mapTilerKey!=="YOUR_MAPTILER_API_KEY",markerSvg=c=>`<svg viewBox="0 0 24 24" aria-hidden="true">${categoryIcons[c]||categoryIcons["その他"]}</svg>`;
function groupedSpots(list=spots){const g=new Map;list.forEach(s=>{const k=s.groupId||`single:${s.id}`;if(!g.has(k))g.set(k,[]);g.get(k).push(s)});return[...g.values()]}
const normalizeText=v=>String(v||"").toLowerCase().replace(/[\s　・ー]/g,"");
function spotSearchText(s){return normalizeText([s.name,s.category,s.area,s.municipality,s.description,s.notes,...(s.tags||[]),...(s.bestFor||[])].join(" "))}
function filteredSpots(f){const q=normalizeText(searchQuery);return spots.filter(s=>{const c=!f.categories.length||f.categories.includes(s.category),a=!f.areas?.length||f.areas.includes(s.area),gs=Object.values(f.tags).filter(x=>x.length);return c&&a&&(!q||spotSearchText(s).includes(q))&&gs.every(tags=>tags.some(t=>s.tags.includes(t)))})}
function initMap(){if(!validKey()){$("setupMessage").hidden=false;return}map=new maplibregl.Map({container:"map",style:cfg.mapStyle.replace("{KEY}",encodeURIComponent(cfg.mapTilerKey)),center:cfg.initialCenter,zoom:cfg.initialZoom,minZoom:cfg.minZoom,maxZoom:cfg.maxZoom,maxBounds:cfg.maxBounds,attributionControl:false});map.addControl(new maplibregl.NavigationControl({showCompass:false}),"bottom-right");map.addControl(new maplibregl.AttributionControl({compact:true}),"bottom-right");map.on("load",()=>{renderMarkers();openSpotFromUrl()});map.on("zoomend",renderMarkers)}
function clusterGroups(list){const units=groupedSpots(list);if(!map)return units.map(g=>({spots:g,cluster:false}));const zoom=map.getZoom(),radius=zoom<11.24?54:36,used=new Set(),out=[];units.forEach((g,i)=>{if(used.has(i))return;used.add(i);const pt=map.project(g[0].coordinates),merged=[...g];units.forEach((h,j)=>{if(used.has(j))return;const q=map.project(h[0].coordinates);if(Math.hypot(pt.x-q.x,pt.y-q.y)<radius){used.add(j);merged.push(...h)}});out.push({spots:merged,cluster:merged.length>g.length})});return out}
function renderMarkers(){if(!map)return;markers.forEach(x=>x.marker.remove());markers=[];clusterGroups(filteredSpots(activeFilters)).forEach(({spots:group,cluster})=>{const p=group[0],anchor=document.createElement("div");anchor.className="marker-anchor";const button=document.createElement("button");button.type="button";button.className=cluster?"cluster-marker":"custom-marker";button.innerHTML=cluster?`<span>${group.length}</span>`:markerSvg(p.category);button.ariaLabel=cluster?`${group.length}件のスポット。タップで拡大`:group.length>1?`${group.length}件のスポット`:p.name;button.onclick=e=>{e.stopPropagation();if(cluster){const lngs=group.map(s=>s.coordinates[0]),lats=group.map(s=>s.coordinates[1]);map.fitBounds([[Math.min(...lngs),Math.min(...lats)],[Math.max(...lngs),Math.max(...lats)]],{padding:70,maxZoom:15,duration:500})}else openGroup(group)};anchor.appendChild(button);if(!cluster&&group.length>1){const badge=document.createElement("span");badge.className="count-badge";badge.textContent=group.length;anchor.appendChild(badge)}const center=cluster?[group.reduce((a,s)=>a+s.coordinates[0],0)/group.length,group.reduce((a,s)=>a+s.coordinates[1],0)/group.length]:p.coordinates;const marker=new maplibregl.Marker({element:anchor,anchor:"center",offset:[0,0]}).setLngLat(center).addTo(map);markers.push({marker,button,ids:group.map(s=>s.id)})});renderAreaChips();updateFilterBadge()}
function openGroup(group){currentGroup=group;currentGroupIndex=0;markers.forEach(m=>m.button.classList.toggle("is-selected",m.ids.some(id=>group.some(s=>s.id===id))));showSpot();$("spotSheet").classList.add("is-open");$("spotSheet").setAttribute("aria-hidden","false");map.easeTo({center:group[0].coordinates,offset:[0,-Math.min($("spotSheet").scrollHeight||360,innerHeight*.52)*.42],duration:420})}
function showSpot(){const s=currentGroup[currentGroupIndex];$("spotName").textContent=s.name;$("spotCategory").textContent=s.category;$("spotArea").textContent=[s.area,s.municipality].filter(Boolean).join("・");$("spotArea").dataset.en=({北部:"NORTH",中部:"CENTRAL",南部:"SOUTH"})[s.area]||"";$("spotDescription").textContent=s.description;$("spotTags").innerHTML=(s.tags||[]).map(t=>`<span>${t}</span>`).join("");const guide=[];if(s.bestFor?.length)guide.push(`<div><h2>おすすめ</h2><p>${s.bestFor.join("、")}</p></div>`);if(s.routeTip)guide.push(`<div><h2>回り方</h2><p>${s.routeTip}</p></div>`);$("spotGuide").innerHTML=guide.join("");$("spotNotesWrap").hidden=!s.notes;$("spotNotes").textContent=s.notes||"";$("spotVerified").textContent=s.verifiedAt?`情報確認日：${s.verifiedAt}`:"";$("googleMapsLink").href=s.googleMapsUrl||`https://www.google.com/maps/search/?api=1&query=${s.coordinates[1]},${s.coordinates[0]}`;$("directionsLink").href=`https://www.google.com/maps/dir/?api=1&destination=${s.coordinates[1]},${s.coordinates[0]}`;history.replaceState(null,"",`?spot=${encodeURIComponent(s.id)}`);renderPhotos(s.photos||[]);$("groupSwitcher").hidden=currentGroup.length<2;$("groupPosition").textContent=`${currentGroupIndex+1} / ${currentGroup.length}`;renderNearby(s)}
function renderNearby(s){const near=spots.filter(x=>x.id!==s.id).map(x=>({x,d:distanceKm(s.coordinates,x.coordinates)})).sort((a,b)=>a.d-b.d).slice(0,6);$("nearbyWrap").hidden=!near.length;$("nearbyList").innerHTML="";near.forEach(({x,d})=>{const b=document.createElement("button");b.type="button";b.className="nearby-card";b.innerHTML=`<img src="${x.photos?.[0]?.src||""}" alt=""><span>${x.name}</span><small>約${d<1?Math.round(d*1000)+"m":d.toFixed(1)+"km"}</small>`;b.onclick=()=>openGroup(groupedSpots(spots).find(g=>g.some(y=>y.id===x.id))||[x]);$("nearbyList").appendChild(b)})}
function renderPhotos(photos){const c=$("photoCarousel");c.innerHTML="";(photos.length?photos:[{src:"assets/placeholder.svg",position:"center"}]).forEach((p,i,a)=>{const d=document.createElement("div");d.className="photo-slide";const img=document.createElement("img");img.src=p.src;img.alt=`${$("spotName").textContent}の写真 ${i+1}`;img.style.objectPosition=p.position||"center";img.draggable=false;d.appendChild(img);if(a.length>1){const dots=document.createElement("div");dots.className="photo-dots";a.forEach((_,j)=>{const dot=document.createElement("span");dot.className=`photo-dot${j===i?" active":""}`;dots.appendChild(dot)});d.appendChild(dots)}c.appendChild(d)});c.scrollLeft=0}
function closeSheet(){$("spotSheet").classList.remove("is-open");$("spotSheet").setAttribute("aria-hidden","true");markers.forEach(m=>m.button.classList.remove("is-selected"))}
function selectedArray(f,key){return key==="categories"?f.categories:(f.tags[key]||=[])}
function initFilters(){const host=$("filterGroups");const add=(label,key,vals)=>{const sec=document.createElement("section");sec.className="filter-section";sec.innerHTML=`<h2>${label}</h2><div class="chip-list"></div>`;vals.forEach(v=>{const b=document.createElement("button");b.type="button";b.className="filter-chip";b.textContent=v;b.dataset.filterKey=key;b.dataset.value=v;b.onclick=()=>{const a=selectedArray(draftFilters,key),i=a.indexOf(v);i>=0?a.splice(i,1):a.push(v);syncFilterUI()};sec.lastChild.appendChild(b)});host.appendChild(sec)};add("エリア","areas",filterSpec.areas||[]);add("カテゴリー","categories",filterSpec.categories);filterSpec.tagGroups.forEach(g=>add(g.label,g.label,g.tags))}
function syncFilterUI(){document.querySelectorAll(".filter-chip").forEach(b=>b.setAttribute("aria-pressed",String(selectedArray(draftFilters,b.dataset.filterKey).includes(b.dataset.value))));const n=filteredSpots(draftFilters).length;$("resultCount").textContent=`該当するスポット：${n}件`;$("zeroMessage").hidden=n!==0;$("applyFilters").disabled=n===0}
const hasFilters=f=>f.categories.length||f.areas?.length||Object.values(f.tags).some(a=>a.length);function updateFilterBadge(){$("filterBadge").hidden=!hasFilters(activeFilters)&&!searchQuery}
function showToast(msg){clearTimeout(toastTimer);$("toast").textContent=msg;$("toast").classList.add("show");toastTimer=setTimeout(()=>$("toast").classList.remove("show"),3000)}
function insideBounds(lng,lat){const b=cfg.maxBounds;return lng>=b[0][0]&&lng<=b[1][0]&&lat>=b[0][1]&&lat<=b[1][1]}
function locate(){if(lastPosition){map.easeTo({center:[lastPosition.coords.longitude,lastPosition.coords.latitude],zoom:15,duration:500});return}if(!map){showToast("地図を読み込んでいます");return}if(!navigator.geolocation){showToast("この端末では現在地を利用できません");return}navigator.geolocation.getCurrentPosition(pos=>{const lng=pos.coords.longitude,lat=pos.coords.latitude;if(!insideBounds(lng,lat)){showToast("現在地はOKINAMAPの表示範囲外です");return}lastPosition=pos;if(!userMarker){const anchor=document.createElement("div");anchor.className="marker-anchor";const pin=document.createElement("div");pin.className="current-location-pin";pin.ariaLabel="現在地";anchor.appendChild(pin);userMarker=new maplibregl.Marker({element:anchor,anchor:"center",offset:[0,0]}).setLngLat([lng,lat]).addTo(map)}else userMarker.setLngLat([lng,lat]);map.easeTo({center:[lng,lat],zoom:15,duration:600})},err=>showToast(err.code===1?"現在地を取得できませんでした。位置情報設定をご確認ください":"現在地を取得できませんでした"),{enableHighAccuracy:true,timeout:10000,maximumAge:60000})}

function renderAreaChips(){const host=$("areaChips");if(!host)return;const areas=["すべて",...(filterSpec.areas||[])];host.innerHTML="";areas.forEach(area=>{const b=document.createElement("button");b.type="button";b.textContent=area;const active=area==="すべて"?!activeFilters.areas.length:activeFilters.areas.includes(area);b.setAttribute("aria-pressed",String(active));b.onclick=()=>{activeFilters.areas=area==="すべて"?[]:[area];closeSheet();renderMarkers();renderSearchResults()};host.appendChild(b)})}
function distanceKm(a,b){const r=6371,dLat=(b[1]-a[1])*Math.PI/180,dLng=(b[0]-a[0])*Math.PI/180,x=Math.sin(dLat/2)**2+Math.cos(a[1]*Math.PI/180)*Math.cos(b[1]*Math.PI/180)*Math.sin(dLng/2)**2;return 2*r*Math.asin(Math.sqrt(x))}
function sortedSpots(list){const arr=[...list];if(sortMode==="nearby"&&lastPosition)arr.sort((a,b)=>distanceKm([lastPosition.coords.longitude,lastPosition.coords.latitude],a.coordinates)-distanceKm([lastPosition.coords.longitude,lastPosition.coords.latitude],b.coordinates));return arr}
function spotCard(s){const b=document.createElement("button");b.type="button";b.className="spot-card";const dist=lastPosition?`<span class="spot-distance">約${distanceKm([lastPosition.coords.longitude,lastPosition.coords.latitude],s.coordinates).toFixed(1)}km</span>`:"";b.innerHTML=`<img src="${s.photos?.[0]?.src||"assets/placeholder.svg"}" alt="" loading="lazy"><span class="spot-card-body"><small>${[({北部:"NORTH",中部:"CENTRAL",南部:"SOUTH"})[s.area]||s.area,s.municipality].filter(Boolean).join("・")}</small><strong>${s.name}</strong><span>${s.description}</span><span class="spot-card-tags">${(s.tags||[]).slice(0,3).join("・")}</span>${dist}</span>`;b.onclick=()=>{const group=groupedSpots(filteredSpots(activeFilters)).find(g=>g.some(x=>x.id===s.id))||[s];$("listSheet").hidden=true;$("searchResults").hidden=true;openGroup(group);currentGroupIndex=group.findIndex(x=>x.id===s.id);showSpot()};return b}
function renderSearchResults(){const host=$("searchResults");const list=sortedSpots(filteredSpots(activeFilters));if(!searchQuery){host.hidden=true;host.innerHTML="";return}host.hidden=false;host.innerHTML=`<p>${list.length}件見つかりました</p>`;if(!list.length)host.innerHTML+=`<div class="empty-result">条件に合うスポットがありません</div>`;list.slice(0,20).forEach(s=>host.appendChild(spotCard(s)))}
function renderList(){const list=sortedSpots(filteredSpots(activeFilters));$("listTitle").textContent=`スポット一覧（${list.length}件）`;$("spotList").innerHTML=list.length?"":`<div class="empty-result">条件に合うスポットがありません</div>`;list.forEach(s=>$("spotList").appendChild(spotCard(s)));$("sortRecommended").setAttribute("aria-pressed",String(sortMode==="recommended"));$("sortNearby").setAttribute("aria-pressed",String(sortMode==="nearby"))}
function openSpotFromUrl(){const id=new URLSearchParams(location.search).get("spot");if(!id)return;const s=spots.find(x=>x.id===id);if(!s)return;const group=groupedSpots(spots).find(g=>g.some(x=>x.id===id))||[s];openGroup(group);currentGroupIndex=group.findIndex(x=>x.id===id);showSpot()}
function initSearchAndList(){const input=$("spotSearch");input.addEventListener("input",()=>{searchQuery=input.value.trim();$("searchClear").hidden=!searchQuery;closeSheet();renderMarkers();renderSearchResults()});input.addEventListener("focus",renderSearchResults);$("searchClear").onclick=()=>{input.value="";searchQuery="";$("searchClear").hidden=true;renderMarkers();renderSearchResults();input.focus()};document.addEventListener("click",e=>{if(!e.target.closest(".map-header")&&!e.target.closest("#searchResults"))$("searchResults").hidden=true});$("listOpen").onclick=()=>{renderList();$("listSheet").hidden=false};$("listClose").onclick=()=>$("listSheet").hidden=true;$("sortRecommended").onclick=()=>{sortMode="recommended";renderList()};$("sortNearby").onclick=()=>{if(!lastPosition){showToast("先に左上のロゴで現在地を表示してください");return}sortMode="nearby";renderList()};$("shareSpot").onclick=async()=>{const s=currentGroup[currentGroupIndex];const data={title:`OKINAMAP｜${s.name}`,text:s.description,url:location.href};try{if(navigator.share)await navigator.share(data);else{await navigator.clipboard.writeText(location.href);showToast("リンクをコピーしました")}}catch{}};renderAreaChips()}

function initOnboarding() {
  const STORAGE_KEY = "okinamap-onboarding-seen-v1";
  const splash = $("splash");
  const modal = $("onboardingModal");
  const track = $("onboardingTrack");
  const dots = [...document.querySelectorAll(".onboarding-dot")];
  const backButton = $("onboardingBack");
  const nextButton = $("onboardingNext");
  const skipButton = $("onboardingSkip");
  const replayButton = $("onboardingReplay");
  const total = dots.length;
  let current = 0;
  let openedFromMenu = false;
  let touchStartX = 0;
  let touchStartY = 0;

  function hasSeenOnboarding() {
    try { return localStorage.getItem(STORAGE_KEY) === "1"; }
    catch { return false; }
  }

  function rememberSeen() {
    try { localStorage.setItem(STORAGE_KEY, "1"); }
    catch { /* Storage may be disabled */ }
  }

  function showModal(fromMenu = false) {
    openedFromMenu = fromMenu;
    current = 0;
    updateSlide(false);
    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("onboarding-open");
    skipButton.focus({ preventScroll: true });
  }

  function closeModal(markSeen = true) {
    if (markSeen) rememberSeen();
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("onboarding-open");
    if (openedFromMenu) replayButton?.focus({ preventScroll: true });
  }

  function updateSlide(animate = true) {
    track.classList.toggle("no-transition", !animate);
    track.style.transform = `translateX(-${current * 100}%)`;
    dots.forEach((dot, index) => {
      dot.classList.toggle("active", index === current);
      dot.setAttribute("aria-current", index === current ? "step" : "false");
    });
    backButton.hidden = current === 0;
    nextButton.textContent = current === total - 1 ? "はじめる" : "次へ";
    nextButton.classList.toggle("is-start", current === total - 1);
    requestAnimationFrame(() => track.classList.remove("no-transition"));
  }

  function goNext() {
    if (current === total - 1) closeModal(true);
    else { current += 1; updateSlide(true); }
  }

  function goBack() {
    if (current > 0) { current -= 1; updateSlide(true); }
  }

  function openAfterSplash() {
    if (!hasSeenOnboarding()) showModal(false);
  }

  nextButton.addEventListener("click", goNext);
  backButton.addEventListener("click", goBack);
  skipButton.addEventListener("click", () => closeModal(true));
  replayButton?.addEventListener("click", () => {
    const filterModal = $("filterModal");
    if (filterModal) filterModal.hidden = true;
    showModal(true);
  });

  track.addEventListener("touchstart", event => {
    const touch = event.changedTouches[0];
    touchStartX = touch.clientX;
    touchStartY = touch.clientY;
  }, { passive: true });

  track.addEventListener("touchend", event => {
    const touch = event.changedTouches[0];
    const dx = touch.clientX - touchStartX;
    const dy = touch.clientY - touchStartY;
    if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy)) return;
    if (dx < 0 && current < total - 1) { current += 1; updateSlide(true); }
    if (dx > 0 && current > 0) { current -= 1; updateSlide(true); }
  }, { passive: true });

  modal.addEventListener("keydown", event => {
    if (event.key === "ArrowRight") goNext();
    if (event.key === "ArrowLeft") goBack();
    if (event.key === "Escape") closeModal(true);
  });

  if (splash) setTimeout(openAfterSplash, 1250);
  else openAfterSplash();
}

$("sheetClose").onclick=closeSheet;$("groupPrev").onclick=()=>{currentGroupIndex=(currentGroupIndex-1+currentGroup.length)%currentGroup.length;showSpot()};$("groupNext").onclick=()=>{currentGroupIndex=(currentGroupIndex+1)%currentGroup.length;showSpot()};$("filterOpen").onclick=()=>{draftFilters=structuredClone(activeFilters);syncFilterUI();$("filterModal").hidden=false};$("filterClose").onclick=()=>{$("filterModal").hidden=true};$("clearFilters").onclick=()=>{draftFilters={categories:[],areas:[],tags:{}};syncFilterUI()};$("applyFilters").onclick=()=>{activeFilters=structuredClone(draftFilters);$("filterModal").hidden=true;updateFilterBadge();closeSheet();if(map)renderMarkers()};$("locateButton").onclick=locate;initFilters();initSearchAndList();initMap();initOnboarding();const sheet=$("spotSheet"),handle=$("sheetHandle");let dragY=null;
handle.addEventListener("click",()=>sheet.classList.toggle("is-expanded"));
handle.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();sheet.classList.toggle("is-expanded")}});
handle.addEventListener("pointerdown",e=>{dragY=e.clientY;handle.setPointerCapture(e.pointerId)});
handle.addEventListener("pointerup",e=>{if(dragY===null)return;const dy=e.clientY-dragY;dragY=null;if(dy<-40)sheet.classList.add("is-expanded");else if(dy>70){if(sheet.classList.contains("is-expanded"))sheet.classList.remove("is-expanded");else closeSheet()}});
})();