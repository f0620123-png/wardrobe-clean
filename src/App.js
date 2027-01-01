import {Recognition,Quality,Evolution} from "./components/Quality";
import {deviceKey,embedded,bootstrap,forget,memory,slot,temporary} from "./lib/device";
import {useVolatileImages} from "./db";
import {call as deviceCall} from "./lib/muse";
import {Devices} from "./components/Devices";
import Daily from "./components/Daily";
import Muse from "./components/Muse";
import Academy,{Feedback} from "./stylist/Academy";
import {learn,learnedScore} from "./stylist/learning";
import BackupPanel from "./components/BackupPanel";
import AnchorPage from "./stylist/AnchorPage";
import {Studio as StyleTools,Review} from "./stylist/Studio";
import {recommend} from "./stylist/today";
import ItemFields from "./components/ItemFields";
import {identify,rename,applyFields,refreshSuggestion} from "./lib/naming";
import {canonicalType,taxonomy} from "./lib/types";
import {temperature,isCold,isHot,lightLayers,layers,itemLabel,thermalFit,missingLayers,validOutfit} from "./lib/warmth";
import FlatLay from "./components/FlatLay";
import TryOn,{SavedLook} from "./components/TryOn";
import QuickCut from "./components/QuickCut";
import CutoutDesk,{sampleItem} from "./components/CutoutDesk";
import WearReview from "./components/WearReview";
import {readCatalog,commitCatalog,storageError} from "./db";
import { Collection, Statistics, OutfitCollage, SampleLooks } from "./components/Collection";
import { Navigation, Week } from "./components/Navigation";
import { Trash2, ImagePlus } from "lucide-react";
import {draftKey} from "./components/SpinTryOn";
import Turntable from "./components/Turntable";
import {Studio, RemoveBackground} from "./components/Studio";
import "./wardrobe.css";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { saveFullImage, loadFullImage, deleteFullImage } from './db';

class ErrorBoundary extends React.Component {
  constructor(props){ super(props); this.state = { hasError:false, message:'' }; }
  static getDerivedStateFromError(error){ return { hasError:true, message:(error && error.message) || '頁面發生錯誤' }; }
  componentDidCatch(error, info){ console.error('ErrorBoundary caught:', error, info); }
  render(){
    if(this.state.hasError){
      return (
        <div style={{minHeight:'100vh', padding:24, background:'linear-gradient(#fbf6ef, #f6f1e8)', fontFamily:"system-ui, -apple-system, Segoe UI, Roboto, 'Noto Sans TC', sans-serif"}}>
          <div style={{maxWidth:760, margin:'40px auto', background:'rgba(255,255,255,0.92)', border:'1px solid rgba(0,0,0,0.08)', borderRadius:20, padding:20, boxShadow:'0 12px 30px rgba(0,0,0,0.08)'}}>
            <div style={{fontSize:22, fontWeight:1000}}>頁面發生錯誤</div>
            <div style={{marginTop:8, color:'rgba(0,0,0,0.68)', lineHeight:1.6}}>請重新整理。若是在批量匯入後發生，通常是某筆單品資料不完整。這版已加入資料自動修復與防呆。</div>
            <div style={{marginTop:12, padding:12, borderRadius:12, background:'rgba(0,0,0,0.04)', fontFamily:'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize:12}}>{this.state.message}</div>
            <button onClick={() => window.location.reload()} style={{marginTop:14, padding:'10px 14px', borderRadius:14, border:'none', background:'#805e50', color:'#fff', fontWeight:900, cursor:'pointer'}}>重新整理</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * ===========
 * LocalStorage Keys & Helpers
 * ===========
 */
const K = {
  CLOSET: "wg_closet",
  PROFILE: "wg_profile",
  FAVORITES: "wg_favorites",
  NOTES: "wg_notes",
  TIMELINE: "wg_timeline",
  STYLE_MEMORY: "wg_style_memory",
  GEMINI_KEY: "wg_gemini_key",
  GEMINI_OK: "wg_gemini_ok",
  CUSTOM_CITIES: "wg_custom_cities"
};

function uid() {
  return Math.random().toString(16).slice(2) + "-" + Date.now().toString(16);
}

function loadJson(key, fallback) {
  try {
    if(deviceKey)return memory.get(key)??fallback;
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

// 優化：LocalStorage 防爆機制
function saveJson(key, value) {
  try {
    if(deviceKey){memory.set(key,value);return true;}
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    if (e && (e.name === "QuotaExceededError" || e.code === 22)) {
      console.error("LocalStorage 已滿：", key);
      return false;
    }
    console.error("saveJson 失敗：", key, e);
    return false;
  }
}

const CITY_ALIASES = {
  "台北": "台北", "臺北": "台北", "taipei": "台北",
  "新北": "新北", "new taipei": "新北",
  "基隆": "基隆", "keelung": "基隆",
  "桃園": "桃園", "taoyuan": "桃園",
  "新竹": "新竹", "hsinchu": "新竹",
  "苗栗": "苗栗", "miaoli": "苗栗",
  "台中": "台中", "臺中": "台中", "taichung": "台中",
  "彰化": "彰化", "changhua": "彰化",
  "南投": "南投", "nantou": "南投",
  "雲林": "雲林", "yunlin": "雲林",
  "嘉義": "嘉義", "chiayi": "嘉義",
  "台南": "台南", "臺南": "台南", "tainan": "台南",
  "高雄": "高雄", "kaohsiung": "高雄",
  "屏東": "屏東", "pingtung": "屏東",
  "宜蘭": "宜蘭", "yilan": "宜蘭",
  "花蓮": "花蓮", "hualien": "花蓮",
  "台東": "台東", "臺東": "台東", "taitung": "台東"
};

// City shortcuts use representative urban points. A name search for 新竹 can return 東港.
const weatherPoints = new Map([
  ["台北", [25.033, 121.5654, "台北市"]],
  ["新竹", [24.8066, 120.9686, "新竹市"]],
  ["新竹縣", [24.8387, 121.0177, "新竹縣竹北市"]],
  ["竹北", [24.8387, 121.0177, "新竹縣竹北市"]],
]);
const emptyWeather = { tempC: null, feelsLikeC: null, humidity: null, code: null };

function normalizeCityName(raw) {
  if (String(raw || "").trim() === "新竹縣") return "新竹縣";
  const s = String(raw || '').trim().replace(/台/g, '臺').replace(/[縣市]$/u, '');
  if (!s) return '';
  const lower = s.toLowerCase();
  return CITY_ALIASES[s] || CITY_ALIASES[lower] || s.replace(/臺/g, '台');
}

function fmtDate(ts) {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * ===========
 * Image compression (優化版：保護 LocalStorage)
 * ===========
 */
// 圖片壓縮工具：將圖片縮小以產生輕量縮圖或傳給 AI 用的高畫質圖
function compressImage(base64Str, maxWidth = 300, quality = 0.7) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error("無法讀取這張照片，請改用 JPG、PNG 或 WebP。"));
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const scale = maxWidth / Math.max(img.width, img.height);
      if (scale >= 1) return resolve(base64Str); // 若圖片已經很小就不處理
      
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL(/^data:image\/(png|webp)/i.test(base64Str) ? "image/webp" : "image/jpeg", quality));
    };
    img.src = base64Str;
  });
}

/**
 * ===========
 * AI Style Memory 邏輯
 * ===========
 */
function buildStyleMemory({ favorites, notes, closet }) {
  const fav = favorites || [];
  const tut = (notes || []).filter((n) => n.type === "tutorial" && !n.disabled && n.aiSummary);

  const tagCount = {};
  const doCount = {};
  const dontCount = {};

  tut.forEach((t) => {
    const s = t.aiSummary;
    if (!s) return;
    (s.tags || []).forEach((x) => (tagCount[x] = (tagCount[x] || 0) + 1));
    (s.do || []).forEach((x) => (doCount[x] = (doCount[x] || 0) + 1));
    (s.dont || []).forEach((x) => (dontCount[x] = (dontCount[x] || 0) + 1));
  });

  const topN = (obj, n) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n).map((x) => x[0]);

  const tagTop = topN(tagCount, 5);
  const doTop = topN(doCount, 5);
  const dontTop = topN(dontCount, 5);

  const catCount = {};
  const matCount = {};
  const colorCount = {};

  const scanOutfit = (outfit) => {
    if (!outfit) return;
    const ids = [outfit.topId, outfit.bottomId, outfit.outerId, outfit.shoeId, ...(outfit.accessoryIds || [])].filter(Boolean);
    ids.forEach((id) => {
      const item = closet.find((c) => c.id === id);
      if (item) {
        catCount[item.category] = (catCount[item.category] || 0) + 1;
        matCount[item.material] = (matCount[item.material] || 0) + 1;
        if (item.colors?.dominant) colorCount[item.colors.dominant] = (colorCount[item.colors.dominant] || 0) + 1;
      }
    });
  };

  fav.forEach((f) => scanOutfit(f.outfit));

  const favStyles = {};
  fav.forEach((f) => {
    const sn = f.styleName || "";
    if (sn) favStyles[sn] = (favStyles[sn] || 0) + 1;
  });

  const parts = [];

  if (fav.length) {
    parts.push("【收藏偏好】");
    parts.push(`常收藏風格：${topN(favStyles, 6).join("、") || "（不足）"}`);
    parts.push(`常用類別：${topN(catCount, 6).join("、") || "（不足）"}`);
    parts.push(`常見材質：${topN(matCount, 5).join("、") || "（不足）"}`);
    parts.push(`常見主色：${topN(colorCount, 6).join("、") || "（不足）"}`);
  }

  if (tut.length) {
    parts.push("\n【教材規則】");
    if (tagTop.length) parts.push(`關鍵標籤：${tagTop.join("、")}`);
    if (doTop.length) parts.push(`建議做：${doTop.join("；")}`);
    if (dontTop.length) parts.push(`避免：${dontTop.join("；")}`);
  }

  if (!parts.length) return "";

  parts.push("\n【Stylist 指令】請優先讓穿搭符合以上偏好與規則，在衣櫥不足時請清楚說明缺少的單品與替代策略。");
  return parts.join("\n");
}

function roughOutfitFromSelected(items) {
  const outfit = { topId: null, bottomId: null, outerId: null, shoeId: null, accessoryIds: [] };
  items.forEach((x) => {
    if (["上衣","洋裝"].includes(x.category) && !outfit.topId) outfit.topId = x.id;
    else if (x.category === "下著" && !outfit.bottomId) outfit.bottomId = x.id;
    else if (x.category === "外套" && !outfit.outerId) outfit.outerId = x.id;
    else if (x.category === "鞋子" && !outfit.shoeId) outfit.shoeId = x.id;
    else outfit.accessoryIds.push(x.id);
  });
  return outfit;
}


function getOutfitItemIds(outfit) {
  if (!outfit) return [];
  return [
    outfit.innerId,
    outfit.topId,
    outfit.outerId,
    outfit.hatId,
    outfit.bottomId,
    outfit.shoeId,
    ...(outfit.accessoryIds || []),
    ...(outfit.jewelryIds || []),
    ...(outfit.bagIds || []),
  ].filter(Boolean);
}

function getRecentWornItemIds(timeline = [], days = 3) {
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const ids = new Set();
  (timeline || []).forEach((t) => {
    const ts = Number(t?.woreAt || 0);
    if (!Number.isFinite(ts) || ts < cutoff) return;
    getOutfitItemIds(t?.outfit).forEach((id) => ids.add(id));
  });
  return ids;
}

function scoreCandidateForSlot(item, slotDef, ctx = {}) {
  if (!item) return -9999;
  let score = 0;

  const weather = ctx.weather || {};
  const feels = temperature(weather);
  if (thermalFit(item,weather)!=="ok") score -= 100;
  const humidity = Number(weather.humidity);
  const occasion = String(ctx.occasion || "日常");
  const recentIds = ctx.recentIds instanceof Set ? ctx.recentIds : new Set();

  // 基礎：同類別加分（避免 slotDef 失配時亂入）
  const allowed = Array.isArray(slotDef?.categories) ? slotDef.categories : null;
  if (allowed && allowed.length && !allowed.includes(item.category)) score -= 6;

  // 最近穿過降權（避免一直推同一件）
  if (recentIds.has(item.id)) score -= 9;

  // 適溫加權：落在 temp 區間加分，超出扣分
  if (Number.isFinite(feels) && item.temp) {
    const minT = Number(item.temp.min);
    const maxT = Number(item.temp.max);
    if (Number.isFinite(minT) && Number.isFinite(maxT)) {
      if (feels >= minT && feels <= maxT) score += 10;
      else {
        const dist = feels < minT ? (minT - feels) : (feels - maxT);
        score -= Math.min(8, Math.round(dist));
      }
    }
  }

  // 濕度高：厚度越低越加分，靴類略扣
  const thickness = Number(item.thickness);
  if (Number.isFinite(humidity) && humidity >= 80 && feels >= 23) {
    if (Number.isFinite(thickness) && thickness <= 2) score += 3;
    if (item.category === "鞋子" && /靴/i.test(String(item.subcategory || item.name || ""))) score -= 3;
  }

  // 情境：正式/上班偏正式，約會偏半正式與有亮點
  const formality = String(item.formality || "休閒");
  if (occasion === "上班" || occasion === "正式") {
    if (formality === "正式") score += 5;
    else if (formality === "半正式") score += 3;
    else score -= 1;
  } else if (occasion === "約會") {
    if (formality === "半正式") score += 3;
    if (item.style && /(極簡|俐落|都會|休閒)/.test(String(item.style))) score += 1;
  } else {
    if (formality === "休閒") score += 1;
  }

  // 四季稍微加分
  if (String(item.season || "") === "四季") score += 1;

  // 最後：有照片/名稱基礎加分（避免壞資料跑前面）
  if (item.image) score += 0.5;
  if (item.name) score += 0.5;

  return score;
}



/**
 * ===========
 * UI Styles
 * ===========
 */
const styles = {
  card: {
    background: "rgba(255,255,255,0.72)",
    border: "1px solid rgba(0,0,0,0.06)",
    borderRadius: 24,
    padding: 20,
    boxShadow: "0 5px 24px rgba(80,50,20,0.04)",
    transition: "transform 0.2s ease, box-shadow 0.2s ease",
    WebkitBackdropFilter: "blur(10px)",
    backdropFilter: "blur(10px)"
  },

  btn: {
    padding: "10px 14px",
    borderRadius: 14,
    border: "1px solid rgba(0,0,0,0.12)",
    background: "rgba(255,255,255,0.88)",
    cursor: "pointer",
    fontWeight: 700
  },
  btnPrimary: {
    padding: "12px 16px",
    borderRadius: 16,
    border: "none",
    color: "white",
    background: "#805e50",
    cursor: "pointer",
    fontWeight: 700
  },
  btnGhost: {
    padding: "10px 12px",
    borderRadius: 14,
    border: "1px solid rgba(0,0,0,0.10)",
    background: "rgba(255,255,255,0.55)",
    cursor: "pointer",
    fontWeight: 650,
    color: "rgba(0,0,0,0.75)"
  },

  input: {
    width: "100%",
    padding: "12px 12px",
    borderRadius: 14,
    border: "1px solid rgba(0,0,0,0.12)",
    background: "rgba(255,255,255,0.9)",
    outline: "none",
    fontSize: 14
  },
  textarea: {
    width: "100%",
    minHeight: 92,
    padding: "12px 12px",
    borderRadius: 14,
    border: "1px solid rgba(0,0,0,0.12)",
    background: "rgba(255,255,255,0.9)",
    outline: "none",
    fontSize: 14
  },

  chip: (active) => ({
    padding: "8px 12px",
    borderRadius: 999,
    border: active ? "1px solid rgba(140,103,83,0.25)" : "1px solid rgba(0,0,0,0.10)",
    background: active ? "rgba(140,103,83,0.12)" : "rgba(255,255,255,0.6)",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 13,
    color: active ? "#794b37" : "rgba(0,0,0,0.70)"
  }),
  segmentWrap: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" },

  sectionTitleRow: { display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginTop: 14 },
  sectionTitle: { fontSize: 16, fontWeight: 750 },

  label: {
    fontSize: 12,
    fontWeight: 650,
    marginBottom: 6,
    color: "rgba(0,0,0,0.65)"
  },

};

function SectionTitle({ title, right }) {
  return (
    <div className="section-header" style={styles.sectionTitleRow}>
      <div style={styles.sectionTitle}>{title}</div>
      {right}
    </div>
  );
}

/**
 * ===========
 * App
 * ===========
 */
export default function App() {
  const [connection,reconnect]=useState(deviceKey);
  useEffect(()=>{
    const connect=()=>{setError("");setInitial(null);reconnect(deviceKey);};
    window.addEventListener("private-wardrobe-connected",connect);
    return()=>window.removeEventListener("private-wardrobe-connected",connect);
  },[]);
  const [progress,setProgress]=useState("正在讀取衣櫥…");
  useEffect(()=>{
    if(!deviceKey)return;
    const check=()=>{
      if(!temporary&&localStorage.getItem(slot)!==deviceKey){window.location.reload();return}
      if(document.hidden)return;
      deviceCall(deviceKey,{action:"deviceCheck"}).catch(err=>{if(err.status===401)forget()})
    };
    const timer=setInterval(check,30000);
    window.addEventListener("pageshow",check);document.addEventListener("visibilitychange",check);
    return()=>{clearInterval(timer);window.removeEventListener("pageshow",check);document.removeEventListener("visibilitychange",check)}
  },[connection]);
  const [initial,setInitial]=useState(null);
  const [error,setError]=useState("");
  useEffect(()=>{
    if(deviceKey){
      useVolatileImages();
      bootstrap(normalizeItem,setProgress).then(setInitial).catch(err=>{if(err.status===401)forget();else setError(storageError(err))});
      return;
    }
    readCatalog(K.CLOSET)
      .then(data=>setInitial({...data, rows:data.rows.map(normalizeItem)}))
      .catch(err=>setError(storageError(err)));
  },[connection]);
  if (!initial) return <main style={{padding:24}}>
    {error&&embedded&&!deviceKey ? <><h1>我的電子衣櫃</h1><p>此視窗無法開啟本機資料庫，請直接配對私人衣櫥。</p><Devices/></>:error ? <><p role="alert">無法開啟衣櫥。{error}</p>
      <button style={styles.btn} onClick={()=>window.location.reload()}>重新讀取</button>{deviceKey?<button onClick={forget}>返回本機衣櫥</button>:<Devices/>}</> : progress}
  </main>;
  return <Wardrobe initial={initial}/>;
}

function Wardrobe({initial}) {
  const [tab, setTab] = useState(typeof window !== "undefined" && window.location.protocol === "file:" ? "spin" : (new URLSearchParams(window.location.search).get("view")==="today"||(!deviceKey&&localStorage.wg_daily_reader))?"today":"closet");
  const [academyTab,setAcademyTab]=useState(0);
  const [hubSub, setHubSub] = useState("favorites");

  const [location, setLocation] = useState("全部");
  const [version, setVersion] = useState(null);

  const [showKeyEditor, setShowKeyEditor] = useState(false);

  const [catFilter, setCatFilter] = useState("全部");
  const [closetQuery, setClosetQuery] = useState("");
  const [activePicker, setActivePicker] = useState("topId");
  const [sortMode, setSortMode] = useState("recommended");
  const [pickForSpin,setPickForSpin]=useState(false);
  const flatDraft=useRef(null);
  const [flatMode,setFlatMode]=useState(false);
  const [trySubject,setTrySubject]=useState({model:"male",person:""});
  const [tryLook,setTryLook]=useState(null);
  const [savedMix, setSavedMix] = useState(null);

  const [geminiKey, setGeminiKey] = useState(() => {
    try { return (localStorage.getItem(K.GEMINI_KEY) || "").trim(); } catch { return ""; }
  });
  const [geminiDraftKey, setGeminiDraftKey] = useState(() => {
    try { return (localStorage.getItem(K.GEMINI_KEY) || "").trim(); } catch { return ""; }
  });
  const geminiKeyRef = useRef(geminiKey || "");

  const weatherRequest = useRef(0);
  const [weather, setWeather] = useState({
    city: "", modeSource: "gps", now: emptyWeather, next: emptyWeather, error: ""
  });
  const [weatherLoading, setWeatherLoading] = useState(false);

  const contentPad = "0 0 18px";
  const isPhone = typeof window !== "undefined" ? window.innerWidth <= 768 : true;

  const [catalog, setCatalog] = useState(initial);
  const closet = catalog.rows;
  async function saveCloset(rows, photos = [], previous = catalog) {
    if(deviceKey){
      if(photos.some(p=>previous.rows.some(r=>r.id===p.id&&r.image)))throw Error("請回主裝置編輯現有照片。");
      const saved={rows,revision:previous.revision+1};
      setCatalog(saved);return saved;
    }
    const saved = await commitCatalog(previous, rows, photos, K.CLOSET);
    setCatalog(saved);
    return saved;
  }
  const closetSafe = useMemo(() => (Array.isArray(closet) ? closet : []).map(normalizeItem), [closet]);
  const [favorites, setFavorites] = useState(() => loadJson(K.FAVORITES, []));
  const [notes, setNotes] = useState(() => loadJson(K.NOTES, []));
  const [timeline, setTimeline] = useState(() => loadJson(K.TIMELINE, []));
  const [profile, setProfile] = useState(() => loadJson(K.PROFILE, { height: 175, weight: 70, bodyType: "H型", gender: "male" }));

  const [selectedIds, setSelectedIds] = useState([]);
  const [mixSlots, setMixSlots] = useState({
    innerId: null,
    topId: null,
    outerId: null,
    hatId: null,
    bottomId: null,
    shoeId: null,
    accessoryIds: [],
    jewelryIds: [],
    bagIds: []
  });
  const [mixOccasion, setMixOccasion] = useState("日常");
  const [mixTempC, setMixTempC] = useState("");

  const [styPrefs,setStyPrefs]=useState(()=>loadJson("wg_local_style_v1",{}));
  const [styTurn,setStyTurn]=useState(0);
  const [styOccasion, setStyOccasion] = useState("日常");
  const [anchorSession,setAnchorSession]=useState(null);
  const [styStyle, setStyStyle] = useState("極簡");

  const [mixWeatherMode, setMixWeatherMode] = useState("now");
  const [styWeatherMode, setStyWeatherMode] = useState("now");
  const [styResponse, setStyResponse] = useState(null);
  const [gapAdvice, setGapAdvice] = useState(null);
  const [gapLoading, setGapLoading] = useState(false);
  const [customCities, setCustomCities] = useState(() => loadJson(K.CUSTOM_CITIES, []));
  const [cityDraft, setCityDraft] = useState("");
  const [mixExplainResult, setMixExplainResult] = useState(null);
  const [showMixOverlay, setShowMixOverlay] = useState(false);
  const [quickFixTarget, setQuickFixTarget] = useState(null);

  const [loading, setLoading] = useState(false);

  const fileRef = useRef(null);
  const fileMultiRef = useRef(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addStage, setAddStage] = useState("idle");
  const [addImage, setAddImage] = useState(null);
  const [addOriginal, setAddOriginal] = useState(null);
  const [ghostImage, setGhostImage] = useState(null);
  const [useGhostImage, setUseGhostImage] = useState(false);
  const [ghostError, setGhostError] = useState("");
  const [addDraft, setAddDraft] = useState(null);
  const [addErr, setAddErr] = useState("");
  const [batchProgress, setBatchProgress] = useState(null); // {total,current,success,failed,running,cancelled,firstError,currentName}
  const batchCancelRef = useRef(false);
  const storageWarnedRef = useRef(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editDraft, setEditDraft] = useState(null);


  // ================= 新增的大圖預覽狀態 =================
  const [fullViewMode, setFullViewMode] = useState(null);
  useEffect(()=>{window.scrollTo(0,0);},[tab,addOpen]);
  // ======================================================

  const museData=useMemo(()=>({favorites,calendar:timeline,lessons:notes,profile:[{...profile,...styPrefs,id:"me"}]}),[favorites,timeline,notes,profile,styPrefs]);
  function receiveMuse(changes){
    const writes=[];
    if(changes.favorites)writes.push([K.FAVORITES,changes.favorites,setFavorites]);
    if(changes.calendar)writes.push([K.TIMELINE,changes.calendar,setTimeline]);
    if(changes.lessons)writes.push([K.NOTES,changes.lessons,setNotes]);
    if(changes.profile?.length){
      const {id,tone,contrast,...body}=changes.profile[0];
      writes.push([K.PROFILE,body,setProfile],["wg_local_style_v1",{tone,contrast},setStyPrefs]);
    }
    if(deviceKey){for(const [,value,set] of writes)set(value);return;}
    const previous=writes.map(([k])=>[k,localStorage.getItem(k)]);
    try{for(const [k,value] of writes)localStorage.setItem(k,JSON.stringify(value));}
    catch(err){
      for(const [k] of previous)localStorage.removeItem(k);
      for(const [k,v] of previous)if(v!==null)localStorage.setItem(k,v);
      throw err;
    }
    for(const [,value,set] of writes)set(value);
  }
  const styleMemory = useMemo(() => buildStyleMemory({ favorites, notes, closet }), [favorites, notes, closet]);
  const recentWornIds = useMemo(() => getRecentWornItemIds(timeline, 3), [timeline]);

  function persistWithQuotaGuard(key, value) {
    const ok = saveJson(key, value);
    if (ok) {
      if (storageWarnedRef.current) storageWarnedRef.current = false;
      return;
    }
    if (!storageWarnedRef.current) {
      storageWarnedRef.current = true;
      alert("部分設定或穿搭紀錄無法寫入網站儲存區。衣物另存於本機資料庫，請勿清除網站資料。");
    }
  }


  useEffect(() => { persistWithQuotaGuard(K.FAVORITES, favorites); }, [favorites]);
  useEffect(() => { persistWithQuotaGuard(K.NOTES, notes); }, [notes]);
  useEffect(() => { persistWithQuotaGuard(K.TIMELINE, timeline); }, [timeline]);
  useEffect(()=>{persistWithQuotaGuard("wg_local_style_v1",styPrefs);},[styPrefs]);
  useEffect(()=>{setStyTurn(0);},[styOccasion,styStyle,styWeatherMode,styPrefs,location]);
  useEffect(() => { persistWithQuotaGuard(K.PROFILE, profile); }, [profile]);
  useEffect(() => { persistWithQuotaGuard(K.CUSTOM_CITIES, customCities); }, [customCities]);
  useEffect(() => { persistWithQuotaGuard(K.STYLE_MEMORY, { updatedAt: Date.now(), styleMemory }); }, [styleMemory]);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.protocol !== "file:") detectWeatherAuto();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch("/api/version", { cache: "no-store" });
        const j = await r.json();
        setVersion(j);
      } catch {
        setVersion(null);
      }
    })();
  }, []);


  function maskedKey(k) {
    const x = String(k || "").trim();
    if (!x) return "未設定";
    if (x.length <= 8) return "已設定";
    return `${x.slice(0, 6)}••••${x.slice(-4)}`;
  }

  function saveGeminiKey() {
    const k = (geminiDraftKey || "").trim();
    geminiKeyRef.current = k;
    setGeminiKey(k);
    try {
      localStorage.setItem(K.GEMINI_KEY, k);
    } catch {}
    alert(k ? "Gemini API Key 已儲存" : "已清除 Gemini API Key");
  }

  function getActiveGeminiKey() {
    return geminiKeyRef.current;
  }

  async function apiPostGemini(payload, signal) {
    const key = getActiveGeminiKey();
    if (!key) throw new Error("請先設定 Gemini API Key");
    const r = await fetch("/api/gemini", {
      signal,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, userApiKey: key })
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j?.error || "Gemini 呼叫失敗");
    return j;
  }


  function weatherCodeMeta(code, feelsLikeC) {
    if (code == null) return { icon: "—", text: "暫無天氣" };
    const c = Number(code);
    let icon = "🌤️";
    let text = "晴時多雲";
    if ([0].includes(c)) { icon = "☀️"; text = "晴"; }
    else if ([1,2,3].includes(c)) { icon = "⛅"; text = "多雲"; }
    else if ([45,48].includes(c)) { icon = "🌫️"; text = "霧"; }
    else if ([51,53,55,56,57,61,63,65,66,67,80,81,82].includes(c)) { icon = "🌧️"; text = "下雨"; }
    else if ([71,73,75,77,85,86].includes(c)) { icon = "❄️"; text = "下雪"; }
    else if ([95,96,99].includes(c)) { icon = "⛈️"; text = "雷雨"; }
    if (typeof feelsLikeC === "number") {
      if (feelsLikeC >= 30) icon = "🥵";
      else if (feelsLikeC <= 12) icon = "🥶";
    }
    return { icon, text };
  }

  async function fetchWeatherByLatLon(lat, lon) {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code` +
      `&hourly=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code` +
      `&timezone=Asia%2FTaipei&forecast_days=3`;
    const r = await fetch(url);
    const j = await r.json();
    const cur = j?.current || {};
    if (!r.ok || !Number.isFinite(cur.temperature_2m)) throw Error("天氣資料暫時無法使用，請重試");
    const nowData = {
      tempC: Number.isFinite(cur.temperature_2m) ? Math.round(cur.temperature_2m) : null,
      feelsLikeC: Number.isFinite(cur.apparent_temperature) ? Math.round(cur.apparent_temperature) : null,
      humidity: Number.isFinite(cur.relative_humidity_2m) ? Math.round(cur.relative_humidity_2m) : null,
      code: cur.weather_code ?? null
    };
    const hourly = j?.hourly || {};
    const times = hourly.time || [];
    const t2m = hourly.temperature_2m || [];
    const ah = hourly.apparent_temperature || [];
    const rh = hourly.relative_humidity_2m || [];
    const wc = hourly.weather_code || [];
    const nextDate = new Date(Date.now() + 32 * 3600000).toISOString().slice(0, 10); // tomorrow in UTC+8
    const targetHours = ["08:00", "09:00", "07:00", "12:00", "06:00"];
    let idx = -1;
    for (const hh of targetHours) { idx = times.findIndex((t) => String(t || "").startsWith(`${nextDate}T${hh}`)); if (idx >= 0) break; }
    if (idx < 0) idx = times.findIndex((t) => String(t || "").startsWith(`${nextDate}T`));
    const nextData = {
      tempC: idx >= 0 && Number.isFinite(t2m[idx]) ? Math.round(t2m[idx]) : null,
      feelsLikeC: idx >= 0 && Number.isFinite(ah[idx]) ? Math.round(ah[idx]) : null,
      humidity: idx >= 0 && Number.isFinite(rh[idx]) ? Math.round(rh[idx]) : null,
      code: idx >= 0 ? (wc[idx] ?? null) : null
    };
    return { now: nowData, next: nextData, time: cur.time };
  }

  async function resolveCity(city) {
    if (weatherPoints.has(city)) return weatherPoints.get(city);
    const q = encodeURIComponent(city);
    const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${q}&count=10&language=zh&format=json`);
    if (!res.ok) throw Error("城市查詢暫時無法使用");
    const { results = [] } = await res.json();
    const picked = results.find(r => r.country_code === "TW") || results[0];
    if (!picked) throw Error("查無此城市，請確認名稱");
    return [picked.latitude, picked.longitude, [picked.admin2, picked.admin3, picked.name].filter(Boolean).join(" · ")];
  }

  async function handleCitySearch(rawCity) {
    const id = ++weatherRequest.current;
    const city = normalizeCityName(rawCity);
    const auto = city === "全部";
    if (auto || weatherPoints.has(city)) setLocation(city);
    let label = auto ? "目前位置" : city;
    let modeSource = "manual";
    setWeatherLoading(true);
    setWeather({ city: label, now: emptyWeather, next: emptyWeather, error: "" });
    setMixTempC("");
    try {
      if (!city) throw Error("請輸入城市名稱");
      let point;
      if (auto) {
        try {
          const { coords } = await new Promise((resolve, reject) =>
            navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000, maximumAge: 600000 }));
          point = [coords.latitude, coords.longitude, "目前位置"];
          modeSource = "gps";
        } catch {
          point = weatherPoints.get("台北");
          modeSource = "fallback";
        }
      } else point = await resolveCity(city);
      if (id !== weatherRequest.current) return;
      label = point[2];
      const result = await fetchWeatherByLatLon(point[0], point[1]);
      if (id !== weatherRequest.current) return;
      setWeather({ ...result, city: label, modeSource, error: "" });
      setMixTempC(String(result.now.feelsLikeC ?? result.now.tempC));
      if (!auto) {
        setLocation(city);
        setCustomCities(prev => Array.from(new Set([city, ...prev])).slice(0, 8));
        setCityDraft("");
      }
    } catch (e) {
      if (id === weatherRequest.current) setWeather({
        city: label, modeSource, now: emptyWeather, next: emptyWeather,
        error: e.message?.startsWith("查無") || e.message?.startsWith("請輸入") ? e.message : "天氣資料暫時無法使用，請重試"
      });
    } finally {
      if (id === weatherRequest.current) setWeatherLoading(false);
    }
  }

  async function moveSelectedItemsToCity(targetCity) {
    const city = normalizeCityName(targetCity);
    if (!city) return;
    if (!selectedIds.length) return alert("請先勾選要轉換的單品");
    try { await saveCloset(closet.map(x => selectedIds.includes(x.id) ? { ...x, location: city } : x)); }
    catch(err) { alert(storageError(err)); return; }
    setCustomCities((prev) => Array.from(new Set([city, ...prev])).slice(0, 8));
  }

  function buildMixQuickFixActions(result) {
    const text = [result?.summary, ...(result?.risks || []), ...(result?.tips || [])].join(" ");
    const actions = [];
    if (/鞋|靴|sneaker/i.test(text)) actions.push({ key: "shoeId", label: "換鞋子" });
    if (/外套|外層|夾克|coat|jacket/i.test(text)) actions.push({ key: "outerId", label: "換外套" });
    if (/包|bag/i.test(text)) actions.push({ key: "bagIds", label: "補包包" });
    if (/上衣|top|襯衫|t恤|毛衣/i.test(text)) actions.push({ key: "topId", label: "換上衣" });
    if (/下著|褲|裙|bottom/i.test(text)) actions.push({ key: "bottomId", label: "換下著" });
    return actions.length ? actions : [{ key: "shoeId", label: "換鞋子" }, { key: "outerId", label: "換外套" }, { key: "bagIds", label: "補包包" }];
  }

  function gapPriorityWeight(p) {
    const s = String(p || "").toLowerCase();
    if (/[高]|high|p1|第一/.test(s)) return 3;
    if (/[中]|medium|p2|第二/.test(s)) return 2;
    if (/[低]|low|p3|第三/.test(s)) return 1;
    return 0;
  }

  function gapPriorityLabel(p) {
    const s = String(p || "");
    if (!s) return "建議補齊";
    if (/[高]|high|p1|第一/.test(s)) return "優先 1";
    if (/[中]|medium|p2|第二/.test(s)) return "優先 2";
    if (/[低]|low|p3|第三/.test(s)) return "優先 3";
    return s;
  }

  function normalizeGapItems(gap) {
    const items = Array.isArray(gap?.missingItems) ? gap.missingItems : Array.isArray(gap?.missing) ? gap.missing : [];
    return [...items].map((x) => ({
      ...x,
      name: x?.name || x?.item || "建議補齊單品",
      reason: x?.reason || x?.why || "補上後能提升整體穿搭彈性。",
      alternatives: Array.isArray(x?.alternatives) ? x.alternatives : (x?.alternative ? [x.alternative] : []),
      priorityLabel: gapPriorityLabel(x?.priority),
      priorityWeight: gapPriorityWeight(x?.priority),
    })).sort((a, b) => (b.priorityWeight - a.priorityWeight) || a.name.localeCompare(b.name, 'zh-Hant'));
  }

  function saveMixExplainToFavorite() {
    if (!mixExplainResult?.outfit) return;
    const fav = {
      id: uid(), type: "mix", createdAt: Date.now(),
      title: `自選｜${mixOccasion}`, outfit: mixExplainResult.outfit,
      why: [mixExplainResult.summary, ...(mixExplainResult.goodPoints || []).map((x) => `優點：${x}`), ...(mixExplainResult.risks || []).map((x) => `注意：${x}`)].filter(Boolean),
      tips: mixExplainResult.tips || [], confidence: mixExplainResult.compatibility ?? 0.7, styleName: mixExplainResult.styleName || "自選搭配",
      meta: { mixSlotsSnapshot: mixSlots }
    };
    addFavoriteAndTimeline(fav, { occasion: mixOccasion, tempC: mixTempC, mixSlots });
    alert("已收藏並寫入時間軸");
  }

  function detectWeatherAuto() {
    return handleCitySearch(location);
  }

  const getWeatherPack = (mode = "now") => {
    const pack = mode === "next" ? weather?.next : weather?.now;
    return pack || { tempC: null, feelsLikeC: null, humidity: null, code: null };
  };

  const getWeatherBrief = (mode = "now") => {
    const w = getWeatherPack(mode);
    return {
      tempC: w?.tempC ?? null,
      feelsLikeC: w?.feelsLikeC ?? null,
      humidity: w?.humidity ?? null,
      code: w?.code ?? null
    };
  };

  const tempDropAlert = (() => {
    const nowF = weather?.now?.feelsLikeC;
    const nextF = weather?.next?.feelsLikeC;
    if (typeof nowF === "number" && typeof nextF === "number" && nowF - nextF >= 4) {
      return `⚠️ 明早體感可能驟降 ${nowF - nextF}°C，建議先備外套`;
    }
    return "";
  })();
  const weatherDisplayCity = weather.city || (weatherLoading ? "定位中" : "未選城市");
  const weatherSource = weather.modeSource === "fallback" ? "未取得定位，預設台北市" :
    weather.modeSource === "gps" ? "GPS" : "指定城市";
  const weatherInfo = [weatherSource, "Open-Meteo", weather.time?.replace("T", " ")].filter(Boolean).join(" · ");

  const closetFiltered = useMemo(() => {
    if (location === "全部") return closetSafe;
    return closetSafe.filter((x) => x.location === location);
  }, [closetSafe, location]);

  /**
   * ===========
   * Core actions
   * ===========
   */
  function openAdd() {
    resetGhostPhoto();
    batchCancelRef.current = false;
    setBatchProgress(null);
    setAddErr("");
    setCatFilter("全部");
    setClosetQuery("");
    setAddOpen(true);
    setAddStage("idle");
    setAddImage(null);
    setAddDraft(null);
    fileRef.current?.click();
  }

  function openBatchImport() {
    resetGhostPhoto();
    batchCancelRef.current = false;
    setBatchProgress(null);
    setAddErr("");
    setCatFilter("全部");
    setClosetQuery("");
    setAddOpen(true);
    setAddStage("batch");
    setAddImage(null);
    setAddDraft(null);
    fileMultiRef.current?.click();
  }

  function resetGhostPhoto() {
    setAddOriginal(null);
    setGhostImage(null);
    setGeneratedMode("");
    setUseGhostImage(false);
    setGhostError("");
  }

  const [generatedMode,setGeneratedMode]=useState("");
  async function storePieces(pieces,original){
    setLoading(true);
    try{
      const rows=await Promise.all(pieces.map(async piece=>normalizeItem({
        ...taxonomy(piece),id:uid(),name:piece.name.trim(),category:piece.category,style:piece.style,
        location:location==="全部"?"台北":location,colors:{dominant:piece.dominant},
        image:await compressImage(piece.image,180,.75),hasOriginalPhoto:true
      })));
      const next=[...rows,...closet];
      await saveCloset(next,rows.map((row,i)=>({id:row.id,image:pieces[i].image,original})));
      setCatFilter("全部");
      setClosetQuery("");
      setTab("closet");
    }finally{setLoading(false);}
  }

  function reconstructionControls(editing) {
    const draft = editing ? editDraft : null;
    const busy = editing ? draft.generating : addStage === "ghost";
    async function generate(mode) {
      if (loading || !geminiKey) return;
      if (!window.confirm("將這件衣物的原圖傳至 Gemini 生成圖片。請先確認你的帳戶可免費使用圖片生成，如費用不明請取消。已確認免費並同意傳送？")) return;
      setLoading(true);
      if (editing) {
        setEditDraft(d => ({...d, generating:true, generationError:""}));
      } else {
        setAddStage("ghost");
        setGhostError("");
      }
      try {
        const source = editing ? await originalPhoto() : addOriginal;
        if (!source) throw new Error("無法讀取原圖。");
        const imageDataUrl = await compressImage(source, 1200, .85);
        const result = await apiPostGemini({task:mode, imageDataUrl});
        const photo = result.imageDataUrl;
        if (!photo) throw new Error("沒有收到處理後的照片。");
        await compressImage(photo, 180, .5);
        const reconstruction = mode === "flatLay" ? "平鋪重建" : "幽靈模特";
        await useProcessedPhoto(photo,editing,reconstruction);
      } catch (error) {
        const message = error.message || "照片處理失敗，請稍後重試。";
        if (editing) setEditDraft(d => ({...d, generationError:message}));
        else setGhostError(message);
      } finally {
        if (editing) setEditDraft(d => ({...d, generating:false}));
        else setAddStage("confirm");
        setLoading(false);
      }
    }
    return (
      <section className="reconstruct" aria-label="AI 商品圖">
        <strong>AI 商品圖</strong>
        <div>
          <button style={styles.btn} disabled={loading || !geminiKey} onClick={()=>generate("ghostMannequin")}>幽靈模特</button>
          <button style={styles.btn} disabled={loading || !geminiKey} onClick={()=>generate("flatLay")}>平鋪重建</button>
        </div>
        <small>{geminiKey ? "確認後會傳送原圖至 Gemini。合成圖會推測遮擋處，請核對剪裁和花紋。" : "請先到「設定」填入支援圖片生成的 Gemini API 金鑰。"}</small>
        {busy && <small role="status">正在生成商品圖…</small>}
        {draft?.generationError && <small role="alert">{draft.generationError}</small>}
        {draft?.reconstruction && <strong>AI 合成 · {draft.reconstruction}{draft.photo ? "（尚未儲存）" : ""}</strong>}
      </section>
    );
  }

  async function useProcessedPhoto(image,editing=false,reconstruction=""){
    const sample=await sampleItem(image).catch(()=>({}));
    if(editing){
      setEditDraft(d=>d&&({...refreshSuggestion(d,sample),recognition:null,photo:image,reconstruction,generationError:""}));
    }else{
      setAddDraft(d=>refreshSuggestion(d,sample));
      setGeneratedMode(reconstruction);
      setGhostImage(image);
      setUseGhostImage(true);
      setGhostError("");
    }
  }

  async function suggestItem(file,ai,source){
    const sample=await sampleItem(source).catch(()=>({}));
    const dominant=/^#[0-9a-f]{6}$/i.test(ai.colors?.dominant)?ai.colors.dominant:sample.dominant||"#888888";
    return {...identify(file.name,ai,dominant,sample.shape),
      colors:{dominant,secondary:ai.colors?.secondary||"#CCCCCC"}};
  }

  // 優化：加入 IndexedDB 大圖存儲與 AI 解析
  async function onPickFile(file) {
    if (loading) return;
    try {
      setLoading(true);
      resetGhostPhoto();
      setAddErr("");
      
      // 1. 將使用者上傳的檔案轉為 Base64
      const reader = new FileReader();
      await new Promise((resolve, reject) => {
        reader.onload = resolve;
        reader.onerror = () => reject(new Error("無法讀取照片"));
        reader.readAsDataURL(file);
      });
      const originalBase64 = reader.result;
      
      setAddStage("compress");
      const thumbBase64 = await compressImage(originalBase64, 180, 0.5);
      const aiBase64 = await compressImage(originalBase64, 1200, 0.85);

      setAddImage(thumbBase64); // UI 上先預覽小圖

      let j = {};
      if (getActiveGeminiKey() && window.confirm("傳送照片給 Gemini 辨識單品？請先確認免費額度。取消即可使用本機分類和取色。")) {
        setAddStage("analyze");
        try {
          j = await apiPostGemini({ task: "vision", imageDataUrl: aiBase64 });
          if (j.error && !j.name) throw new Error(j.error);
        } catch {
          setAddErr("AI 辨識暫時無法使用，已改用本機建議，請核對後入庫。");
          j = {};
        }
      }

      const newItem = {
        id: uid(),
        image: thumbBase64, 
        ...await suggestItem(file,j,originalBase64),
        style: j.style || "極簡",
        material: j.material || "未知",
        thickness: j.thickness || 3,
        temp: j.temp || { min: 15, max: 25 },
        notes: j.notes || "",
        confidence: j.confidence ?? 0,
        aiMeta: j._meta || null,
        location: location === "全部" ? "台北" : location
      };

      setAddOriginal(originalBase64);
      setAddDraft({...newItem,season:j.season||"四季"});
      setAddStage("confirm");
      
    } catch (e) {
      setAddErr(e.message || "處理失敗");
      setAddStage("idle");
      setAddImage(null);
    } finally {
      setLoading(false);
    }
  }

  async function confirmAdd() {
    if (!addDraft || !addOriginal || loading) return;
    setLoading(true);
    setGhostError("");
    try {
      const enhanced = useGhostImage ? ghostImage : null;
      const image = enhanced ? await compressImage(enhanced, 180, 0.5) : addDraft.image;
      const normalized = normalizeItem({ ...addDraft, reconstruction:enhanced?generatedMode:"", image, hasOriginalPhoto: Boolean(enhanced) });
      await saveCloset([normalized,...closet],[{
        id:normalized.id,image:enhanced || addOriginal,original:enhanced ? addOriginal : null
      }]);
      setAddOpen(false);
      setAddStage("idle");
      setAddDraft(null);
      setAddImage(null);
      resetGhostPhoto();
      setAddErr("已成功入庫 1 件");
    } catch (err) {
      setGhostError("單品尚未入庫。"+storageError(err));
    } finally {
      setLoading(false);
    }
  }

  // 查看大圖
  async function handleViewFullImage(id, fallbackThumb) {
    const image = await loadFullImage(id).catch(()=>null);
    setFullViewMode(image || fallbackThumb);
  }

  // 刪除衣物時，同步刪除大圖
  async function handleDeleteItem(id) {
    if(deviceKey){alert("請在主裝置刪除衣物。");return;}
    if (!window.confirm("確定刪除此衣物？")) return;
    try { await saveCloset(closet.filter(x=>x.id!==id)); }
    catch(err) { alert(storageError(err)); return; }
    setSelectedIds(selectedIds.filter((x) => x !== id));
  }

  async function moveItem(id) {
    try { await saveCloset(
      closet.map((x) => {
        if (x.id !== id) return x;
        const next = x.location === "台北" ? "新竹" : "台北";
        return { ...x, location: next };
      })
    ); } catch(err) { alert(storageError(err)); }
  }

  function toggleSelect(id) {
    setSelectedIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }


  function getMixSelectedIds() {
    return [
      mixSlots.innerId,
      mixSlots.topId,
      mixSlots.outerId,
      mixSlots.hatId,
      mixSlots.bottomId,
      mixSlots.shoeId,
      ...(mixSlots.accessoryIds || []),
      ...(mixSlots.jewelryIds || []),
      ...(mixSlots.bagIds || [])
    ].filter(Boolean);
  }

  function setMixSlotSingle(slotKey, itemId) {
    setMixSlots((prev) => ({
      ...prev,
      [slotKey]: prev[slotKey] === itemId ? null : itemId
    }));
  }

  function toggleMixSlotMulti(slotKey, itemId) {
    setMixSlots((prev) => {
      const arr = Array.isArray(prev[slotKey]) ? prev[slotKey] : [];
      const next = arr.includes(itemId) ? arr.filter((x) => x !== itemId) : [...arr, itemId];
      return { ...prev, [slotKey]: next };
    });
  }

  async function runMixExplain() {
    const slotIds = getMixSelectedIds();
    const effectiveIds = slotIds.length ? slotIds : selectedIds;
    const selectedItems = closetSafe.filter((x) => effectiveIds.includes(x.id));
    if (selectedItems.length === 0) return alert("請先在槽位放入衣物（或到衣櫥勾選）");

    setLoading(true);
    try {
      const j = await apiPostGemini({
        task: "mixExplain",
        selectedItems,
        profile,
        styleMemory,
        weather: getWeatherBrief(mixWeatherMode),
        tempC: getWeatherBrief(mixWeatherMode).feelsLikeC,
        occasion: mixOccasion
      });
      const outfit = roughOutfitFromSelected(selectedItems);
      setMixExplainResult({ ...j, outfit });
      setShowMixOverlay(false);
      setQuickFixTarget(null);
    } catch (e) {
      alert(e.message || "失敗");
    } finally {
      setLoading(false);
    }
  }

  const styWeather=getWeatherPack(styWeatherMode);
  const styKey=JSON.stringify([styWeatherMode,styWeather,location,styOccasion,styStyle,catalog.revision]);
  const styPool=closetFiltered.filter(item=>thermalFit(item,styWeather)==="ok");
  const styResult=styResponse?.key===styKey ? styResponse.result : null;
  async function runStylist() {
    if(missingLayers(styPool,styWeather).length) return;
    setStyResponse(null);
    setLoading(true);
    try {
      const j = await apiPostGemini({
        task: "stylist",
        closet:styPool.map(({id,name,category,location,style,colors,temp,material,thickness,warmth,subcategory,season,fit,sleeve})=>({id,name,category,location,style,colors,temp,material,thickness,warmth,subcategory,season,fit,sleeve})),
        profile,
        location,
        occasion: styOccasion,
        style: styStyle,
        styleMemory,
        weather: getWeatherBrief(styWeatherMode),
        tempC: temperature(styWeather)
      });
      if (!j?.outfit || !validOutfit(j.outfit,styPool,styWeather)) {
        throw Error("這次回覆沒有完整符合穿搭條件，請參考上方本機建議。");
      }
      setStyResponse({key:styKey,result:j});
    } catch (e) {
      alert(e.message || "失敗");
    } finally {
      setLoading(false);
    }
  }

  function saveStylistToFavorite() {
    if (!styResult) return;
    const fav = {
      id: uid(),
      type: "stylist",
      createdAt: Date.now(),
      title: `AI｜${styOccasion}｜${styStyle}`,
      outfit: styResult.outfit,
      why: styResult.why || [],
      tips: styResult.tips || [],
      confidence: styResult.confidence ?? 0.75,
      styleName: styResult.styleName || styStyle,
      meta: styResult._meta || null
    };
    addFavoriteAndTimeline(fav, { occasion: styOccasion, tempC: temperature(styWeather), style: styStyle });
    alert("已收藏並寫入時間軸");
  }

  function addFavoriteAndTimeline(fav, extra) {
    setFavorites((prev) => [fav, ...prev]);
    setTimeline((prev) => [
      {
        id: uid(),
        createdAt: Date.now(),
        refFavoriteId: fav.id, lookId:fav.lookId,
        title: fav.title,
        styleName: fav.styleName,
        confidence: fav.confidence,
        outfit: fav.outfit,
        note: "",
        satisfaction: "",
        extra: extra || {}
      },
      ...prev
    ]);
  }

  function wearThisOutfitNow({ title, outfit, styleName, confidence, extra, refFavoriteId = null, lookId }) {
    if (!outfit) return;
    const entry = {
      id: uid(),
      createdAt: Date.now(),
      woreAt: Date.now(),
      refFavoriteId, lookId,
      title: title || "今日穿搭",
      styleName: styleName || "今日搭配",
      confidence: confidence ?? 0.8,
      outfit,
      note: "",
      satisfaction: "",
      extra: { ...(extra || {}), wearMode: "today" }
    };
    setTimeline((prev) => [entry, ...prev]);
    return entry;
  }

  function wearFavoriteNow(fav, extra = {}) {
    if (!fav?.outfit) return;
    wearThisOutfitNow({
      title: `今天穿｜${fav.title}`,
      outfit: fav.outfit,
      styleName: fav.styleName,
      confidence: fav.confidence,
      refFavoriteId: fav.id, lookId:fav.lookId,
      extra,
    });
    alert("已寫入今日穿搭紀錄");
  }

  function markTimelineSatisfaction(id, value) {
    setTimeline((prev) => prev.map((t) => t.id === id ? { ...t, satisfaction: t.satisfaction === value ? "" : value } : t));
  }

  async function runClosetGap() {
    if (!closet.length) return alert("請先建立一些衣物，AI 才能分析缺口");
    setGapLoading(true);
    try {
      const j = await apiPostGemini({
        task: "closetGap",
        closet,
        profile,
        styleMemory,
        favorites,
        weather: getWeatherBrief("now"),
        location,
      });
      setGapAdvice(j);
    } catch (e) {
      alert(e.message || "缺少單品分析失敗");
    } finally {
      setGapLoading(false);
    }
  }

  function deleteFavorite(id) {
    if (!window.confirm("刪除這筆收藏？（時間軸仍保留引用，建議一併清理）")) return;
    const photo=favorites.find(f=>f.id===id)?.lookId;
    if(photo && !timeline.some(t=>t.lookId===photo)) deleteFullImage(photo).catch(()=>{});
    setFavorites(favorites.filter((x) => x.id !== id));
  }

  function deleteTimeline(id) {
    if (!window.confirm("刪除這筆時間軸紀錄？")) return;
    const photo=timeline.find(t=>t.id===id)?.lookId;
    if(photo && !favorites.some(f=>f.lookId===photo) && !timeline.some(t=>t.id!==id && t.lookId===photo)) deleteFullImage(photo).catch(()=>{});
    setTimeline(timeline.filter((x) => x.id !== id));
  }

  function commitLearning(next){
    if(!saveJson(K.NOTES,next)){alert("儲存空間不足，請先匯出備份或減少圖片。");return false;}
    setNotes(next);
    return true;
  }
  const learning=useMemo(()=>learn(notes,timeline,getOutfitItemIds),[notes,timeline]);
  const localPrefs=useMemo(()=>({...styPrefs,learning}),[styPrefs,learning]);


  /**
   * ===========
   * Render helpers
   * ===========
   */
  function getItemById(id) {
    return closetSafe.find((x) => x.id === id) || null;
  }

  function renderOutfit(outfit) {
    const top = outfit?.topId ? getItemById(outfit.topId) : null;
    const bottom = outfit?.bottomId ? getItemById(outfit.bottomId) : null;
    const outer = outfit?.outerId ? getItemById(outfit.outerId) : null;
    const shoe = outfit?.shoeId ? getItemById(outfit.shoeId) : null;
    const acc = [...new Set([
      ...(outfit?.accessoryIds || []),
      ...(outfit?.jewelryIds || []),
      ...(outfit?.bagIds || []),
    ])].map(getItemById).filter(Boolean);

    const Item = ({ label, item }) => (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "10px 0",
          borderBottom: "1px solid rgba(0,0,0,0.06)"
        }}
      >
        <div style={{ fontWeight: 700, width: 66, color: "rgba(0,0,0,0.55)" }}>{label}</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 10 }}>
          {item?.image ? (
            <img
              src={item.image}
              alt=""
              style={{ width: 38, height: 38, borderRadius: 12, objectFit: "cover", border: "1px solid rgba(0,0,0,0.08)" }}
            />
          ) : (
            <div style={{ width: 38, height: 38, borderRadius: 12, background: "rgba(0,0,0,0.06)" }} />
          )}
          <div style={{ lineHeight: 1.15 }}>
            <div style={{ fontWeight: 750 }}>{item?.name || "（缺）"}</div>
            <div style={{ fontSize: 13, color: "rgba(0,0,0,0.55)" }}>
              {item ? `${item.category}｜${item.location}` : "衣櫥不足或未選擇"}
            </div>
          </div>
        </div>
      </div>
    );

    return (
      <div>
        {outfit?.topId && <Item label="上衣" item={top} />}
        {outfit?.innerId && <Item label="內著" item={getItemById(outfit.innerId)} />}
        {outfit?.hatId && <Item label="帽子" item={getItemById(outfit.hatId)} />}
        {outfit?.bottomId && <Item label="下著" item={bottom} />}
        {outfit?.outerId && <Item label="外套" item={outer} />}
        {outfit?.shoeId && <Item label="鞋子" item={shoe} />}
        <div style={{ paddingTop: 10 }}>
          <div style={{ fontWeight: 700, color: "rgba(0,0,0,0.55)", marginBottom: 8 }}>配件</div>
          {acc.length ? (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {acc.map((x) => (
                <div
                  key={x.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "8px 10px",
                    borderRadius: 14,
                    background: "rgba(255,255,255,0.78)",
                    border: "1px solid rgba(0,0,0,0.08)"
                  }}
                >
                  <img src={x.image} alt="" style={{ width: 28, height: 28, borderRadius: 10, objectFit: "cover" }} />
                  <div style={{ fontWeight: 750, fontSize: 13 }}>{x.name}</div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: 13, color: "rgba(0,0,0,0.55)" }}>（無）</div>
          )}
        </div>
      </div>
    );
  }


  function pickFirstByCategories(items, categories) {
    return (items || []).find((it) => categories.includes(it.category)) || null;
  }

  function pickManyByCategories(items, categories) {
    return (items || []).filter((it) => categories.includes(it.category));
  }

  function buildPreviewSlotsFromSelectedItems(items) {
    const list = items || [];
    return {
      hat: pickFirstByCategories(list, ["帽子"]),
      outer: pickFirstByCategories(list, ["外套"]),
      top: pickFirstByCategories(list, ["上衣","洋裝"]),
      inner: pickFirstByCategories(list, ["內著", "內搭"]),
      bottom: pickFirstByCategories(list, ["下著"]),
      shoe: pickFirstByCategories(list, ["鞋子"]),
      bags: pickManyByCategories(list, ["包包"]),
      accessories: pickManyByCategories(list, ["配件"]),
      jewelry: pickManyByCategories(list, ["飾品"]),
    };
  }

  function buildPreviewSlotsFromOutfit(outfit) {
    if (!outfit) return null;
    const slot = {
      hat: null,
      outer: outfit.outerId ? getItemById(outfit.outerId) : null,
      top: outfit.topId ? getItemById(outfit.topId) : null,
      inner: outfit.innerId ? getItemById(outfit.innerId) : null,
      bottom: outfit.bottomId ? getItemById(outfit.bottomId) : null,
      shoe: outfit.shoeId ? getItemById(outfit.shoeId) : null,
      bags: [],
      accessories: [],
      jewelry: [],
    };

    (outfit.accessoryIds || []).forEach((id) => {
      const it = getItemById(id);
      if (!it) return;
      if (it.category === "包包") slot.bags.push(it);
      else if (it.category === "飾品") slot.jewelry.push(it);
      else if (it.category === "帽子" && !slot.hat) slot.hat = it;
      else if (it.category === "內著" || it.category === "內搭") {
        if (!slot.inner) slot.inner = it;
        else slot.accessories.push(it);
      } else if (it.category === "配件") slot.accessories.push(it);
      else slot.accessories.push(it);
    });

    if (!slot.hat && outfit.hatId) slot.hat = getItemById(outfit.hatId);
    if (!slot.inner && outfit.innerId) slot.inner = getItemById(outfit.innerId);
    return slot;
  }


  function OutfitPreviewBoard({ title = "穿搭示意圖", subtitle, selectedItems = null, outfit = null }) {
    const slots = selectedItems ? buildPreviewSlotsFromSelectedItems(selectedItems) : buildPreviewSlotsFromOutfit(outfit);
    const hasAny = !!(slots && (slots.hat || slots.outer || slots.top || slots.inner || slots.bottom || slots.shoe || (slots.bags||[]).length || (slots.accessories||[]).length || (slots.jewelry||[]).length));
    if (!hasAny) return null;

    const gender = profile?.gender || "other";
    const bodyType = profile?.bodyType || "H型";

    const alphaize = (c, a) => {
      if (!c) return `rgba(0,0,0,${a})`;
      if (String(c).startsWith("#")) {
        const hex = c.replace("#", "");
        const norm = hex.length === 3 ? hex.split("").map((x) => x + x).join("") : hex;
        const n = parseInt(norm, 16);
        if (Number.isNaN(n)) return c;
        const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
        return `rgba(${r},${g},${b},${a})`;
      }
      if (String(c).startsWith("rgb(")) return c.replace("rgb(", "rgba(").replace(")", `,${a})`);
      return c;
    };

    const toneOf = (it, fallback, a = 0.42) => alphaize(it?.colors?.dominant || it?.colors?.secondary || fallback, a);
    const borderOf = (it, fallback) => alphaize(it?.colors?.dominant || it?.colors?.secondary || fallback, 0.76);

    const shapePreset = (() => {
      const base = {
        shoulder: gender === "female" ? 84 : 94,
        waist: gender === "female" ? 62 : 76,
        hip: gender === "female" ? 86 : 80,
        torsoH: gender === "female" ? 118 : 112,
        armW: gender === "female" ? 20 : 22,
        upperArmH: 56,
        forearmH: 46,
        legW: gender === "female" ? 22 : 24,
        thighH: 52,
        calfH: 58,
        head: gender === "female" ? 48 : 52,
      };
      if (bodyType === "倒三角形" || bodyType === "倒三角") {
        base.shoulder += 14; base.waist -= 4; base.hip -= 5;
      } else if (bodyType === "梨形") {
        base.shoulder -= 6; base.waist += 2; base.hip += 14;
      } else if (bodyType === "沙漏型") {
        base.shoulder += 4; base.waist -= 8; base.hip += 8;
      } else if (bodyType === "圓形(O型)" || bodyType === "圓形") {
        base.waist += 14; base.hip += 8; base.torsoH += 6;
      }
      return base;
    })();

    const boardW = 240;
    const boardH = 344;
    const cx = 120;
    const headY = 18;
    const neckY = headY + shapePreset.head - 2;
    const shoulderY = neckY + 8;
    const torsoTop = shoulderY + 2;
    const torsoBottom = torsoTop + shapePreset.torsoH;
    const hipY = torsoTop + Math.round(shapePreset.torsoH * 0.56);
    const crotchY = torsoBottom - 2;
    const thighTop = crotchY - 2;
    const thighBottom = thighTop + shapePreset.thighH;
    const calfTop = thighBottom - 4;
    const shoeY = calfTop + shapePreset.calfH + 2;

    const shoulderHalf = shapePreset.shoulder / 2;
    const waistHalf = shapePreset.waist / 2;
    const hipHalf = shapePreset.hip / 2;
    const torsoLeft = cx - 60;
    const torsoWidth = 120;
    const torsoClip = `polygon(${50 - (shoulderHalf/1.55)}% 0%, ${50 + (shoulderHalf/1.55)}% 0%, ${50 + (waistHalf/1.35)}% 58%, ${50 + (hipHalf/1.4)}% 100%, ${50 - (hipHalf/1.4)}% 100%, ${50 - (waistHalf/1.35)}% 58%)`;

    const silhouetteTone = gender === "female" ? "rgba(18,18,18,0.10)" : "rgba(12,12,12,0.11)";
    const outlineTone = "rgba(0,0,0,0.18)";

    const layerImgStyle = (fit = "cover", pos = "center") => ({
      width: "100%", height: "100%", objectFit: fit, objectPosition: pos, display: "block", filter: "saturate(1.02) contrast(1.02)"
    });

    const WearLayer = ({ item, style, clipPath, fit = "cover", pos = "center", tintFallback = "#999", tintAlpha = 0.18, z = 3, radius = 0, borderRadius }) => {
      if (!item) return null;
      return (
        <div style={{ position: "absolute", ...style, overflow: "hidden", clipPath, zIndex: z, borderRadius: borderRadius ?? radius, border: `1px solid ${borderOf(item, tintFallback)}`, background: toneOf(item, tintFallback, tintAlpha) }}>
          <img src={item.image} alt="" style={layerImgStyle(fit, pos)} />
          <div style={{ position: "absolute", inset: 0, background: toneOf(item, tintFallback, 0.12) }} />
        </div>
      );
    };

    const Pin = ({ item, top, left, size = 54, ring = false, label }) => {
      if (!item) return null;
      return (
        <div style={{ position: "absolute", top, left, width: size, textAlign: "center", zIndex: 9 }}>
          <div style={{
            width: size, height: size, borderRadius: 14, overflow: "hidden",
            border: ring ? "2px solid rgba(140,103,83,0.35)" : "1px solid rgba(0,0,0,0.10)",
            background: "#fff", boxShadow: "0 4px 12px rgba(0,0,0,0.10)"
          }}>
            <img src={item.image} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          </div>
          <div style={{ marginTop: 4, fontSize: 10, fontWeight: 650, color: "rgba(0,0,0,0.68)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {label || item.name}
          </div>
        </div>
      );
    };

    const GroupChips = ({ label, items }) => {
      if (!items?.length) return null;
      return (
        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: 13, color: "rgba(0,0,0,0.55)", marginBottom: 6, fontWeight: 650 }}>{label}</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {items.map((it) => (
              <div key={it.id} style={{ display: "flex", alignItems: "center", gap: 6, background: "rgba(0,0,0,0.04)", border: "1px solid rgba(0,0,0,0.06)", borderRadius: 999, padding: "6px 10px" }}>
                <img src={it.image} alt="" style={{ width: 18, height: 18, borderRadius: 6, objectFit: "cover" }} />
                <span style={{ fontSize: 11, fontWeight: 650 }}>{it.name}</span>
              </div>
            ))}
          </div>
        </div>
      );
    };

    const topFitPos = slots.top?.category === "外套" ? "center top" : "center 28%";
    const bottomIsSkirt = /裙/.test(String(slots.bottom?.subcategory || "")) || /skirt/i.test(String(slots.bottom?.name || ""));

    return (
      <div style={{ marginTop: 12, ...styles.card }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div style={{ fontWeight: 750 }}>{title}</div>
          <div style={{ fontSize: 11, color: "rgba(0,0,0,0.45)", fontWeight: 700 }}>
            {gender === "male" ? "男體" : gender === "female" ? "女體" : "中性"} · {bodyType}
          </div>
        </div>
        <div style={{ marginTop: 4, fontSize: 13, color: "rgba(0,0,0,0.55)" }}>
          {subtitle || "人物穿搭示意（貼圖 + 配色覆蓋），用來快速判斷比例與整體感。"}
        </div>

        <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: isPhone ? "1fr" : "240px 1fr", gap: 12 }}>
          <div style={{
            position: "relative",
            height: boardH,
            borderRadius: 18,
            border: "1px solid rgba(0,0,0,0.08)",
            background: "linear-gradient(180deg, rgba(255,255,255,0.92), rgba(245,240,232,0.92))",
            overflow: "hidden"
          }}>
            <div style={{ position: "absolute", inset: 0, opacity: 0.05, backgroundImage: "linear-gradient(rgba(0,0,0,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,.5) 1px, transparent 1px)", backgroundSize: "22px 22px" }} />

            {/* 人體底輪廓 */}
            <div style={{ position: "absolute", inset: 0, zIndex: 1 }}>
              <div style={{ position: "absolute", top: headY, left: cx - shapePreset.head/2, width: shapePreset.head, height: shapePreset.head, borderRadius: "50%", background: silhouetteTone, border: `1px solid ${outlineTone}` }} />
              <div style={{ position: "absolute", top: neckY - 2, left: cx - 10, width: 20, height: 12, borderRadius: 8, background: silhouetteTone, border: `1px solid ${outlineTone}` }} />
              <div style={{ position: "absolute", top: torsoTop, left: torsoLeft, width: torsoWidth, height: shapePreset.torsoH, clipPath: torsoClip, background: silhouetteTone, border: `1px solid ${outlineTone}` }} />

              {/* 上臂/前臂，比例更自然 */}
              {["L","R"].map((side) => {
                const dir = side === "L" ? -1 : 1;
                const upperX = cx + dir * (shoulderHalf + 2) - (dir === 1 ? 2 : shapePreset.armW);
                const foreX = upperX + dir * 4;
                return (
                  <React.Fragment key={side}>
                    <div style={{ position: "absolute", top: shoulderY + 6, left: upperX, width: shapePreset.armW, height: shapePreset.upperArmH, borderRadius: 18, background: silhouetteTone, border: `1px solid ${outlineTone}`, transform: `rotate(${dir * 8}deg)` }} />
                    <div style={{ position: "absolute", top: shoulderY + 54, left: foreX, width: Math.max(14, shapePreset.armW - 2), height: shapePreset.forearmH, borderRadius: 16, background: silhouetteTone, border: `1px solid ${outlineTone}`, transform: `rotate(${dir * 10}deg)` }} />
                  </React.Fragment>
                );
              })}

              {/* 大腿/小腿 */}
              <div style={{ position: "absolute", top: thighTop, left: cx - shapePreset.legW - 6, width: shapePreset.legW, height: shapePreset.thighH, borderRadius: 18, background: silhouetteTone, border: `1px solid ${outlineTone}` }} />
              <div style={{ position: "absolute", top: thighTop, left: cx + 6, width: shapePreset.legW, height: shapePreset.thighH, borderRadius: 18, background: silhouetteTone, border: `1px solid ${outlineTone}` }} />
              <div style={{ position: "absolute", top: calfTop, left: cx - shapePreset.legW + 2 - 6, width: Math.max(14, shapePreset.legW - 4), height: shapePreset.calfH, borderRadius: 16, background: silhouetteTone, border: `1px solid ${outlineTone}` }} />
              <div style={{ position: "absolute", top: calfTop, left: cx + 8, width: Math.max(14, shapePreset.legW - 4), height: shapePreset.calfH, borderRadius: 16, background: silhouetteTone, border: `1px solid ${outlineTone}` }} />
            </div>

            {/* 單品貼圖層：更像穿搭 app */}
            <div style={{ position: "absolute", inset: 0, zIndex: 3 }}>
              {slots.hat && (
                <WearLayer item={slots.hat} style={{ top: headY - 4, left: cx - (shapePreset.head/2) - 6, width: shapePreset.head + 12, height: Math.max(20, shapePreset.head * 0.45) }} borderRadius={999} pos="center 22%" tintFallback="#777" tintAlpha={0.10} z={4} />
              )}

              {slots.inner && (
                <WearLayer item={slots.inner} style={{ top: torsoTop + 12, left: cx - 38, width: 76, height: Math.min(56, shapePreset.torsoH * 0.42) }} clipPath="polygon(10% 0%, 90% 0%, 82% 100%, 18% 100%)" pos="center 28%" fit="cover" tintFallback="#999" tintAlpha={0.08} z={2} />
              )}

              {slots.top && (
                <WearLayer item={slots.top} style={{ top: torsoTop + 4, left: torsoLeft + 8, width: torsoWidth - 16, height: Math.min(86, shapePreset.torsoH * 0.66) }} clipPath={torsoClip} pos={topFitPos} fit="cover" tintFallback="#6b5cff" tintAlpha={0.06} z={4} />
              )}

              {slots.outer && (
                <WearLayer item={slots.outer} style={{ top: torsoTop + 2, left: torsoLeft - 4, width: torsoWidth + 8, height: Math.min(102, shapePreset.torsoH * 0.8) }} borderRadius={gender === "female" ? 24 : 18} pos="center 22%" fit="cover" tintFallback="#555" tintAlpha={0.04} z={5} />
              )}

              {slots.bottom && (
                <WearLayer
                  item={slots.bottom}
                  style={{ top: hipY - 2, left: cx - (bottomIsSkirt ? 48 : 44), width: bottomIsSkirt ? 96 : 88, height: bottomIsSkirt ? 82 : 92 }}
                  clipPath={bottomIsSkirt ? "polygon(16% 0%, 84% 0%, 100% 100%, 0% 100%)" : "polygon(18% 0%, 82% 0%, 76% 100%, 24% 100%)"}
                  pos={bottomIsSkirt ? "center 18%" : "center 26%"}
                  fit="cover"
                  tintFallback="#777"
                  tintAlpha={0.06}
                  z={4}
                />
              )}

              {/* 褲裝時，左右腿加貼圖延伸，視覺更像穿上去 */}
              {slots.bottom && !bottomIsSkirt && (
                <>
                  <WearLayer item={slots.bottom} style={{ top: thighTop + 4, left: cx - shapePreset.legW - 7, width: shapePreset.legW + 2, height: shapePreset.thighH + 8 }} borderRadius={12} pos="center 38%" fit="cover" tintFallback="#666" tintAlpha={0.03} z={3} />
                  <WearLayer item={slots.bottom} style={{ top: thighTop + 4, left: cx + 5, width: shapePreset.legW + 2, height: shapePreset.thighH + 8 }} borderRadius={12} pos="center 38%" fit="cover" tintFallback="#666" tintAlpha={0.03} z={3} />
                </>
              )}

              {slots.shoe && (
                <>
                  <WearLayer item={slots.shoe} style={{ top: shoeY, left: cx - 40, width: 32, height: 14 }} borderRadius={999} pos="center" fit="cover" tintFallback="#333" tintAlpha={0.06} z={6} />
                  <WearLayer item={slots.shoe} style={{ top: shoeY, left: cx + 8, width: 32, height: 14 }} borderRadius={999} pos="center" fit="cover" tintFallback="#333" tintAlpha={0.06} z={6} />
                </>
              )}

              {/* 配件定位：帽/包/飾品更直覺（貼在身上） */}
              {slots.bags?.[0] && (
                <div style={{ position: "absolute", top: hipY + 8, left: cx + hipHalf - 6, width: 40, height: 52, zIndex: 7, transform: "rotate(-8deg)" }}>
                  <div style={{ position: "absolute", top: -14, left: 2, width: 34, height: 22, border: `2px solid ${borderOf(slots.bags[0], "#666")}`, borderBottom: "none", borderRadius: "18px 18px 0 0", opacity: 0.75 }} />
                  <div style={{ width: "100%", height: "100%", borderRadius: 10, overflow: "hidden", border: `1px solid ${borderOf(slots.bags[0], "#666")}`, background: toneOf(slots.bags[0], "#777", 0.08) }}>
                    <img src={slots.bags[0].image} alt="" style={layerImgStyle("cover", "center")} />
                  </div>
                </div>
              )}
              {slots.jewelry?.[0] && (
                <div style={{ position: "absolute", top: torsoTop + 10, left: cx - 12, width: 24, height: 24, zIndex: 7 }}>
                  <div style={{ position: "absolute", inset: 0, borderRadius: "50%", border: `2px solid ${borderOf(slots.jewelry[0], "#777")}`, background: "rgba(255,255,255,0.55)" }} />
                  <img src={slots.jewelry[0].image} alt="" style={{ position: "absolute", inset: 3, width: 18, height: 18, objectFit: "cover", borderRadius: "50%" }} />
                </div>
              )}
              {slots.accessories?.[0] && (
                <div style={{ position: "absolute", top: shoulderY + 66, left: cx + shoulderHalf + 4, width: 28, height: 28, zIndex: 7 }}>
                  <div style={{ width: "100%", height: "100%", borderRadius: 8, overflow: "hidden", border: `1px solid ${borderOf(slots.accessories[0], "#777")}`, background: toneOf(slots.accessories[0], "#777", 0.08) }}>
                    <img src={slots.accessories[0].image} alt="" style={layerImgStyle("cover", "center")} />
                  </div>
                </div>
              )}
            </div>

            {/* 角落縮圖（保留可讀性） */}
            <Pin item={slots.hat} top={8} left={8} size={42} label="帽" />
            <Pin item={slots.top} top={62} left={8} size={46} ring label="上" />
            <Pin item={slots.outer} top={116} left={8} size={42} label="外" />
            <Pin item={slots.bottom} top={170} left={8} size={46} ring label="下" />
            <Pin item={slots.shoe} top={226} left={8} size={42} label="鞋" />
          </div>

          <div style={{ minWidth: 0 }}>
            <div style={{ display: "grid", gridTemplateColumns: isPhone ? "1fr 1fr" : "repeat(3, minmax(0,1fr))", gap: 8 }}>
              {[["帽子", slots.hat], ["內著", slots.inner], ["上衣", slots.top], ["外套", slots.outer], ["下著", slots.bottom], ["鞋子", slots.shoe]].map(([label, it]) => (
                <div key={label} style={{ borderRadius: 12, border: "1px solid rgba(0,0,0,0.08)", background: "rgba(255,255,255,0.72)", padding: 8 }}>
                  <div style={{ fontSize: 11, color: "rgba(0,0,0,0.5)", fontWeight: 650 }}>{label}</div>
                  {it ? (
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6 }}>
                      <img src={it.image} alt="" style={{ width: 24, height: 24, borderRadius: 8, objectFit: "cover" }} />
                      <div style={{ fontSize: 11, fontWeight: 650, lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{it.name}</div>
                    </div>
                  ) : <div style={{ marginTop: 6, fontSize: 11, color: "rgba(0,0,0,0.35)" }}>未放入</div>}
                </div>
              ))}
            </div>

            <div style={{ marginTop: 8, padding: 8, borderRadius: 12, background: "rgba(140,103,83,0.05)", border: "1px solid rgba(140,103,83,0.12)" }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#794b37" }}>輪廓模式</div>
              <div style={{ marginTop: 4, fontSize: 12, color: "rgba(0,0,0,0.65)" }}>
                {gender === "male" ? "男體比例" : gender === "female" ? "女體比例" : "中性比例"} · 身形 {bodyType}
              </div>
              <div style={{ marginTop: 4, fontSize: 11, color: "rgba(0,0,0,0.5)" }}>
                已套用單品貼圖（帽/上衣/外套/下著/鞋）＋主色覆蓋
              </div>
            </div>

            <GroupChips label="配件" items={slots.accessories} />
            <GroupChips label="飾品" items={slots.jewelry} />
            <GroupChips label="包包" items={slots.bags} />
          </div>
        </div>
      </div>
    );
  }

  /**
   * ===========
   * Top Bar
   * ===========
   */
  const [showMemory, setShowMemory] = useState(false);

  function weatherMenu() {
    return (
      <>
        <div>
            <div style={styles.segmentWrap}>
              {["全部", "台北", "新竹", ...customCities.filter((c) => !["台北", "新竹"].includes(c))].slice(0, 8).map((x) => (
                <button key={x} style={styles.chip(location === x)} onClick={() => handleCitySearch(x)}>{x}</button>
              ))}
            </div>

            <div style={{ ...styles.card, padding: isPhone ? 14 : 16, borderRadius: 22 }}>
              <div style={{ display: "grid", gridTemplateColumns: isPhone ? "72px 1fr" : "86px 1fr", gap: 12, alignItems: "center", minHeight: isPhone ? 112 : 124 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <div
                    style={{
                      width: isPhone ? 64 : 76,
                      height: isPhone ? 64 : 76,
                      borderRadius: 20,
                      background: "rgba(255,255,255,0.8)",
                      border: "1px solid rgba(0,0,0,0.08)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: isPhone ? 34 : 40
                    }}
                  >
                    {weatherCodeMeta(weather?.now?.code, weather?.now?.feelsLikeC).icon}
                  </div>
                </div>

                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{ fontWeight: 750, fontSize: isPhone ? 15 : 17, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {weatherDisplayCity} · {weatherCodeMeta(weather?.now?.code, weather?.now?.feelsLikeC).text}
                    </div>
                    <div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>

                      <button
                        style={{ ...styles.btnGhost, width: 34, height: 32, padding: 0, borderRadius: 10, fontSize: 16 }}
                        onClick={detectWeatherAuto}
                        disabled={weatherLoading}
                        aria-label="更新天氣"
                        title="更新天氣"
                      >
                        {weatherLoading ? "…" : "↻"}
                      </button>
                    </div>
                  </div>

                  <div
                    style={{
                      marginTop: 6,
                      minHeight: isPhone ? 44 : 48,
                      fontSize: isPhone ? 12 : 13,
                      lineHeight: 1.35,
                      color: tempDropAlert ? "#6b4e00" : "rgba(0,0,0,0.58)",
                      background: tempDropAlert ? "rgba(255,208,0,0.14)" : "rgba(255,255,255,0.55)",
                      border: tempDropAlert ? "1px solid rgba(255,184,0,0.28)" : "1px solid rgba(0,0,0,0.06)",
                      borderRadius: 12,
                      padding: "8px 10px"
                    }}
                  >
                    {tempDropAlert || (weather?.error ? weather.error : weatherLoading ? "查詢中…" : weatherInfo)}
                  </div>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 8, marginTop: 10 }}>
                <div style={{ border: "1px solid rgba(0,0,0,0.08)", background: "rgba(255,255,255,0.72)", borderRadius: 14, padding: "8px 10px" }}>
                  <div style={{ fontSize: 10, color: "rgba(0,0,0,0.5)" }}>溫度</div>
                  <div style={{ fontWeight: 750, fontSize: isPhone ? 16 : 18 }}>{weather?.now?.tempC ?? "--"}°C</div>
                </div>
                <div style={{ border: "1px solid rgba(0,0,0,0.08)", background: "rgba(255,255,255,0.72)", borderRadius: 14, padding: "8px 10px" }}>
                  <div style={{ fontSize: 10, color: "rgba(0,0,0,0.5)" }}>體感</div>
                  <div style={{ fontWeight: 750, fontSize: isPhone ? 16 : 18 }}>{weather?.now?.feelsLikeC ?? "--"}°C</div>
                </div>
                <div style={{ border: "1px solid rgba(0,0,0,0.08)", background: "rgba(255,255,255,0.72)", borderRadius: 14, padding: "8px 10px" }}>
                  <div style={{ fontSize: 10, color: "rgba(0,0,0,0.5)" }}>濕度</div>
                  <div style={{ fontWeight: 750, fontSize: isPhone ? 16 : 18 }}>{weather?.now?.humidity ?? "--"}%</div>
                </div>
              </div>
            </div>

            <button style={styles.btnGhost} onClick={() => setShowMemory((v) => !v)}>
              {showMemory ? "隱藏 AI 記憶" : "顯示 AI 記憶"}
            </button>
          </div>

        {showMemory && <p className="memory">{styleMemory || "收藏搭配或加入教材後，就能查看風格偏好。"}</p>}
      </>
    );
  }

  function TodayFeedCard() {
    const todayWeather = getWeatherPack("now");
    const todayMeta = weatherCodeMeta(todayWeather?.code, todayWeather?.feelsLikeC);
    const todayDirection = (() => {
      const feels = temperature(todayWeather);
      if (!Number.isFinite(feels)) return "先以乾淨比例與舒服層次為主，外出前再依體感調整。";
      if (feels <= 16) return "今天偏冷，請穿保暖長袖、厚長褲和保暖外套。";
      if (feels <= 22) return "今天適合薄外套或輕層次搭配，整體以俐落、乾淨為主。";
      if (feels >= 26) return "穿短袖和輕薄下著，進冷氣房可帶薄外套。";
      return "今天可選透氣上衣與輕便下著，早晚溫差大時可帶薄外套。";
    })();
    const latestDiary = (timeline || [])[0] || null;
    const gapItems = normalizeGapItems(gapAdvice);
    const suggestedFavorite = (() => {
      const satBonus = { "滿意": 10, "普通": 3, "不滿意": -8 };
      const ranked = (favorites || []).filter(f => f?.outfit && validOutfit(f.outfit,closetFiltered,todayWeather)).map((f) => {
        const ids = getOutfitItemIds(f.outfit);
        const recentPenalty = ids.reduce((acc, id) => acc + (recentWornIds.has(id) ? 1 : 0), 0);
        const linkedDiary = (timeline || []).find((t) => t.refFavoriteId === f.id);
        const bonus = linkedDiary ? (satBonus[linkedDiary.satisfaction] || 0) : 0;
        return { f, score: ((Number(f.confidence) || 0.7) * 100) - recentPenalty * 10 + bonus };
      }).sort((a, b) => b.score - a.score);
      return ranked[0]?.f || null;
    })();

    return (
      <div style={{ ...styles.card, marginTop: 12, border: "1px solid rgba(140,103,83,0.16)", background: "linear-gradient(180deg, rgba(140,103,83,0.07), rgba(255,255,255,0.82))" }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 750 }}>Today Feed</div>
            <div style={{ marginTop: 4, fontSize: 13, color: "rgba(0,0,0,0.58)" }}>{weatherDisplayCity} · {todayMeta.icon} {todayMeta.text} · 體感 {todayWeather?.feelsLikeC ?? "--"}°C</div>
          </div>
          <div style={{ ...styles.chip(true), cursor: "default" }}>今日穿搭</div>
        </div>

        <div style={{ marginTop: 10, padding: 12, borderRadius: 14, background: "rgba(255,255,255,0.76)", border: "1px solid rgba(0,0,0,0.06)" }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "#794b37" }}>今日方向</div>
          <div style={{ marginTop: 6, fontSize: 14, lineHeight: 1.55, color: "rgba(0,0,0,0.78)" }}>{todayDirection}</div>
          {styleMemory ? <div style={{ marginTop: 6, fontSize: 12, color: "rgba(0,0,0,0.5)" }}>已同步你的 Style Memory 偏好，推薦會優先貼近既有審美。</div> : null}
        </div>

        <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: isPhone ? "1fr" : "1.2fr .8fr", gap: 10 }}>
          <div style={{ padding: 12, borderRadius: 14, background: "rgba(255,255,255,0.76)", border: "1px solid rgba(0,0,0,0.06)" }}>
            <div style={{ fontWeight: 750 }}>今天可先從這裡開始</div>
            <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: isPhone ? "1fr" : "repeat(3, minmax(0,1fr))", gap: 8 }}>
              <button style={styles.btnPrimary} onClick={() => setTab("stylist")}>AI 幫我搭</button>
              <button style={styles.btn} onClick={() => setTab("mix")}>去自選分析</button>
              <button style={styles.btn} onClick={runClosetGap} disabled={gapLoading}>{gapLoading ? "分析中…" : "缺少單品"}</button>
            </div>
            {suggestedFavorite ? (
              <div style={{ marginTop: 10, padding: 10, borderRadius: 12, background: "rgba(140,103,83,0.05)", border: "1px solid rgba(140,103,83,0.14)" }}>
                <div style={{ fontWeight: 700 }}>推薦直接穿這套</div>
                <div style={{ marginTop: 4, fontSize: 13, color: "rgba(0,0,0,0.58)" }}>{suggestedFavorite.title}</div>
                <div style={{ marginTop: 8, display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button style={styles.btnPrimary} onClick={() => wearFavoriteNow(suggestedFavorite, { source: "today-feed" })}>今天穿這套</button>
                  <button style={styles.btn} onClick={() => { setTab("hub"); setHubSub("favorites"); }}>看收藏</button>
                </div>
              </div>
            ) : null}
          </div>

          <div style={{ padding: 12, borderRadius: 14, background: "rgba(255,255,255,0.76)", border: "1px solid rgba(0,0,0,0.06)" }}>
            <div style={{ fontWeight: 750 }}>最近紀錄</div>
            {latestDiary ? (
              <>
                <div style={{ marginTop: 8, fontSize: 13, color: "rgba(0,0,0,0.58)" }}>{latestDiary.title}</div>
                <div style={{ marginTop: 4, fontSize: 12, color: "rgba(0,0,0,0.45)" }}>{fmtDate(latestDiary.woreAt || latestDiary.createdAt)}</div>
                <div style={{ marginTop: 8, display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {latestDiary.satisfaction ? <span style={{ fontSize: 11, padding: "4px 8px", borderRadius: 999, background: "rgba(0,0,0,0.05)" }}>感受：{latestDiary.satisfaction}</span> : <span style={{ fontSize: 11, color: "rgba(0,0,0,0.4)" }}>尚未標記感受</span>}
                  {getOutfitItemIds(latestDiary.outfit).some((id) => recentWornIds.has(id)) ? <span style={{ fontSize: 11, padding: "4px 8px", borderRadius: 999, background: "rgba(0,0,0,0.05)" }}>已納入近三日降權</span> : null}
                </div>
                <button style={{ ...styles.btn, marginTop: 10, width: "100%" }} onClick={() => { setTab("hub"); setHubSub("diary"); }}>查看時間軸</button>
              </>
            ) : (
              <div style={{ marginTop: 8, fontSize: 13, color: "rgba(0,0,0,0.5)" }}>還沒有今日紀錄。建議先讓 AI 幫你搭一套，或在自選頁完成分析後直接穿上。</div>
            )}
          </div>
        </div>

        {gapAdvice ? (
          <div style={{ marginTop: 10, padding: 12, borderRadius: 14, background: "rgba(255,255,255,0.78)", border: "1px solid rgba(0,0,0,0.06)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <div style={{ fontWeight: 750 }}>缺少單品 AI 建議</div>
              <button style={styles.btnGhost} onClick={runClosetGap} disabled={gapLoading}>{gapLoading ? "更新中…" : "重新分析"}</button>
            </div>
            <div style={{ marginTop: 6, fontSize: 14, color: "rgba(0,0,0,0.78)", lineHeight: 1.55 }}>{gapAdvice.summary || gapAdvice.wardrobeSummary || "AI 已完成衣櫥缺口分析。"}</div>
            {(gapAdvice.missingItems || []).length ? (
              <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                {gapAdvice.missingItems.slice(0, 3).map((x, idx) => (
                  <div key={idx} style={{ padding: 10, borderRadius: 12, background: "rgba(140,103,83,0.05)", border: "1px solid rgba(140,103,83,0.12)" }}>
                    <div style={{ fontWeight: 700 }}>{idx + 1}. {x.name || x.item || "建議補齊單品"}</div>
                    <div style={{ marginTop: 4, fontSize: 13, color: "rgba(0,0,0,0.65)" }}>{x.reason || x.why || "補上後可提升搭配完整度與彈性。"}</div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  function renderCloset() {
    const selectedItems = closetSafe.filter(item => selectedIds.includes(item.id));
    return <>
      {pickForSpin && <p className="spin-invite">{closetSafe.length?"數位分身已就緒，點選單品後按「用所選單品搭配」。":"分身已就緒，請先按 ＋ 將自己的衣物加入衣櫥。"}</p>}
      <Collection recognition={<Recognition items={closetFiltered} edit={openEditItem} apply={async changes=>{
 const patches=new Map(changes.map(c=>[c.item.id,c.patch]));
 await saveCloset(closet.map(i=>patches.has(i.id)?{...i,...patches.get(i.id)}:i));
}}/>} pickForSpin={pickForSpin} items={closetFiltered} empty={!closetSafe.length} location={location}
        category={catFilter} setCategory={setCatFilter} query={closetQuery} setQuery={setClosetQuery}
        selected={selectedIds} actions={{
          anchor:item=>openAnchors([item]),
          cutout:()=>setTab("cutout"),spin:()=>setTab("spin"), batch:openBatchImport, add:openAdd, toggle:toggleSelect,
          zoom:handleViewFullImage, edit:openEditItem, move:moveItem, remove:handleDeleteItem,
          resetCity:()=>handleCitySearch("全部")
        }}>
        {selectedItems.length > 0 && (
          <div className="closet-selection">
            <strong>已選 {selectedItems.length} 件</strong>
            <button className="solid" onClick={()=>openAnchors(selectedItems)}>鎖定所選並搭配</button>
            <button style={styles.btnPrimary} onClick={() => startMixFromCloset(selectedItems)}>用所選單品搭配</button>
            <button style={styles.btn} onClick={() => setSelectedIds([])}>清除</button>
            <label>移動到{" "}
              <select value="" onChange={(event) => moveSelectedItemsToCity(event.target.value)}>
                <option value="" disabled>選擇地點</option>
                {[...new Set(["台北", "新竹", ...customCities])].map((city) => <option key={city}>{city}</option>)}
              </select>
            </label>
          </div>
        )}

      </Collection>
        <details className="closet-feed">
          <summary>今日穿搭與天氣建議</summary>
          {TodayFeedCard()}
        </details>
      </>;
  }

  function openAnchors(items,fromMix=false) {
    setAnchorSession({locked:items.map(i=>i.id)});
    if(fromMix){setStyOccasion(mixOccasion);setStyWeatherMode(mixWeatherMode);}
    setTab("stylist");
    window.scrollTo(0,0);
  }

  function saveAnchored(items) {
    const record={id:uid(),type:"mix",createdAt:Date.now(),title:"指定搭配｜"+styOccasion+" · "+styStyle,
      styleName:styStyle,outfit:slotsForItems(items)};
    const next=[record,...favorites];
    if(!saveJson(K.FAVORITES,next)){alert("無法儲存收藏，請確認本機空間。");return false;}
    setFavorites(next);
    return true;
  }

  function slotsForItems(items) {
    const { topId, bottomId, outerId, shoeId } = roughOutfitFromSelected(items);
    const idsFor = (category) => items.filter((item) => item.category === category).map((item) => item.id);
    return {
      topId, bottomId, outerId, shoeId,
      innerId: idsFor("內著")[0] || idsFor("內搭")[0] || null,
      hatId: idsFor("帽子")[0] || null,
      bagIds: idsFor("包包"),
      jewelryIds: idsFor("飾品"),
      accessoryIds: idsFor("配件"),
    };
  }

  function saveDaily(items,title,today){
    const id=uid(),record={id,createdAt:Date.now(),type:"mix",title,outfit:slotsForItems(items)};
    const next=today?[{...record,woreAt:Date.now(),satisfaction:"",extra:{wearMode:"today",tempC:temperature(getWeatherPack())}},...timeline]:[record,...favorites];
    if(!saveJson(today?K.TIMELINE:K.FAVORITES,next)){alert("無法儲存，請確認本機空間。");return;}
    if(today)setTimeline(next);else setFavorites(next);
  }
  function startMixFromCloset(items,fromAnchor=false) {
    if(!fromAnchor)setAnchorSession(null);
    setPickForSpin(false);
    setMixSlots(slotsForItems(items));
    setMixExplainResult(null);
    setSavedMix(null);
    setQuickFixTarget(null);
    setActivePicker("topId");
    setTab("mix");
  }

  function openEditItem(item) {
    if (!item) return;
    setEditDraft({
      ...taxonomy(item),
      warmth:item.warmth || "",
      reconstruction: item.reconstruction || "",
      color: item.colors?.dominant,
      id: item.id,
      name: item.name || "",
      category: item.category || "上衣",
      style: item.style || "休閒",
      location: item.location || "台北",
      tempMin: Number(item?.temp?.min ?? 15),
      tempMax: Number(item?.temp?.max ?? 28),
    });
    setEditOpen(true);
    if(item.category==="待分類" && !item.typeCleared){
      setEditDraft(d=>({...d,recognizing:true}));
      loadFullImage(item.id).catch(()=>null)
        .then(url=>sampleItem(url||item.image))
        .then(sample=>setEditDraft(d=>d?.id===item.id && !d.photo && d.name===item.name
          ? refreshSuggestion(d,sample) : d))
        .catch(()=>{}) // Keep the draft editable if the old photo cannot be read.
        .finally(()=>setEditDraft(d=>d?.id===item.id?{...d,recognizing:false}:d));
    }
  }

  async function recheckItem(){
    const {id,photo}=editDraft;
    const update=patch=>setEditDraft(d=>d?.id===id?{...d,...patch}:d);
    update({recognizing:true,recognition:null,recognitionError:""});
    try{
      const sample=await sampleItem(photo||await loadFullImage(id)||getItemById(id).image);
      if(!sample.shape)throw new Error();
      const result=identify("",{},sample.dominant,sample.shape);
      update({recognition:{...result,color:sample.dominant||editDraft.color}});
    }catch{
      update({recognitionError:"無法確認類型，請直接輸入品名或選擇分類。"});
    }finally{update({recognizing:false});}
  }

  async function originalPhoto(){
    const item=getItemById(editDraft.id);
    return await loadFullImage(item.id+":original") || await loadFullImage(item.id) || item.image;
  }

  async function saveEditItem() {
    if (!editDraft?.id) return;

    const nextMin = Number(editDraft.tempMin);
    const nextMax = Number(editDraft.tempMax);

    setLoading(true);
    try {
      const photos=[];
      let photo={};
      if(editDraft.photo){
        const original=await originalPhoto();
        const enhanced=editDraft.photo!==original;
        photo={image:await compressImage(editDraft.photo,180,0.65),hasOriginalPhoto:enhanced};
        photos.push({id:editDraft.id,image:editDraft.photo,original:enhanced?original:null});
      }
      await saveCloset(closet.map((x) => {
        if (x.id !== editDraft.id) return x;
        return {
          ...x, ...photo,
          ...taxonomy(editDraft),
          warmth:editDraft.warmth,
          customRange:x.customRange || nextMin!==x.temp.min || nextMax!==x.temp.max,
          reconstruction:editDraft.reconstruction,
          colors: {...x.colors, dominant:editDraft.color},
          name: String(editDraft.name || "").trim() || x.name || "未命名單品",
          category: editDraft.category || x.category || "上衣",
          style: editDraft.style || x.style || "休閒",
          location: editDraft.location || x.location || "台北",
          temp: {
            min: Number.isFinite(nextMin) ? nextMin : (x.temp?.min ?? 15),
            max: Number.isFinite(nextMax) ? nextMax : (x.temp?.max ?? 28),
          },
        };
      }),photos);
    } catch(err) { alert(storageError(err)); return; }
    finally { setLoading(false); }
    setEditOpen(false);
    setEditDraft(null);
  }

  const pickerListRef = useRef(null);

  useEffect(() => {
    if (tab !== "mix" || !quickFixTarget || activePicker !== quickFixTarget) return;
    const timer = setTimeout(() => pickerListRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    return () => clearTimeout(timer);
  }, [tab, quickFixTarget, activePicker]);

  function renderMix() {
    const slotDefs = {
      upper: [
        { key: "topId", label: "上衣／洋裝", categories: ["上衣","洋裝"], multi: false },
        { key: "innerId", label: "內著", categories: ["內著", "內搭"], multi: false },
        { key: "outerId", label: "外套", categories: ["外套"], multi: false },
        { key: "hatId", label: "帽子", categories: ["帽子"], multi: false },
      ],
      lower: [
        { key: "bottomId", label: "下著", categories: ["下著"], multi: false },
        { key: "shoeId", label: "鞋子", categories: ["鞋子"], multi: false },
      ],
      acc: [
        { key: "accessoryIds", label: "配件", categories: ["配件"], multi: true },
        { key: "jewelryIds", label: "飾品", categories: ["飾品"], multi: true },
        { key: "bagIds", label: "包包", categories: ["包包"], multi: true },
      ],
    };

    const allSlotDefs = [...slotDefs.upper, ...slotDefs.lower, ...slotDefs.acc];
    const currentDef = allSlotDefs.find((s) => s.key === activePicker) || allSlotDefs[0];
    const isQuickFixMode = !!quickFixTarget && activePicker === quickFixTarget;
    const pickerItems = (() => {
      const base = closetFiltered.filter((x) => (currentDef.categories || []).includes(x.category));
      const ranked = base.map((x) => ({ item: x, score: scoreCandidateForSlot(x, currentDef, { weather: getWeatherPack(mixWeatherMode), occasion: mixOccasion, recentIds: recentWornIds }) }));
      const sorter = {
        recommended: (a, b) => b.score - a.score,
        safe: (a, b) => ((b.item.formality === "休閒") - (a.item.formality === "休閒")) || b.score - a.score,
        style: (a, b) => ((b.item.style ? 1 : 0) - (a.item.style ? 1 : 0)) || b.score - a.score,
      }[sortMode] || ((a, b) => b.score - a.score);
      return ranked.sort(sorter).map((x) => x.item);
    })();

    const selectedSlotIds = getMixSelectedIds();
    const selectedItems = closetSafe.filter((x) => selectedSlotIds.includes(x.id));

    const slotHas = (def, id) => {
      if (def.multi) return (mixSlots[def.key] || []).includes(id);
      return mixSlots[def.key] === id;
    };

    const onPickForSlot = (def, id) => {
      if (def.multi) toggleMixSlotMulti(def.key, id);
      else setMixSlotSingle(def.key, id);
    };

    const renderSlot = (def) => {
      const ids = def.multi ? (mixSlots[def.key] || []) : (mixSlots[def.key] ? [mixSlots[def.key]] : []);
      const items = ids.map(getItemById).filter(Boolean);
      const active = activePicker === def.key;

      return (
        <div className="mix-slot"
          key={def.key}
          onClick={() => setActivePicker(def.key)}
          style={{
            ...styles.card,
            padding: 14,
            cursor: "pointer",
            border: active ? "1px solid rgba(140,103,83,0.35)" : "1px solid rgba(0,0,0,0.06)",
            background: active ? "rgba(140,103,83,0.05)" : "rgba(255,255,255,0.72)"
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <div style={{ fontWeight: 750, fontSize: 15 }}>{def.label}</div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "rgba(0,0,0,0.55)" }}>
              {def.multi ? `${items.length} 件` : (items[0] ? "已選" : "未選")}
            </div>
          </div>

          {items.length === 0 ? (
            <div style={{ marginTop: 10, fontSize: 13, fontWeight: 700, color: "rgba(0,0,0,0.38)" }}>
              尚未選擇
            </div>
          ) : def.multi ? (
            <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
              {items.map((it) => (
                <div key={it.id} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 10px", borderRadius: 999, background: "rgba(0,0,0,0.04)" }}>
                  <img src={it.image} alt="" style={{ width: 26, height: 26, borderRadius: 8, objectFit: "cover" }} />
                  <span style={{ fontSize: 13, fontWeight: 650 }}>{it.name}</span>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 10 }}>
              <img src={items[0].image} alt="" style={{ width: 44, height: 44, borderRadius: 12, objectFit: "cover", border: "1px solid rgba(0,0,0,0.08)" }} />
              <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.2 }}>{items[0].name}</div>
            </div>
          )}
        </div>
      );
    };

    const itemIds = new Set(selectedItems.map((item) => item.id));
    const currentOutfit = Object.fromEntries(Object.entries(mixSlots).map(([key, value]) => [
      key, Array.isArray(value) ? value.filter((id) => itemIds.has(id)) : (itemIds.has(value) ? value : null),
    ]));
    const outfitKey = JSON.stringify(currentOutfit);
    const look = tryLook?.key===outfitKey ? tryLook : null;
    const mixSignature = JSON.stringify([mixOccasion, currentOutfit, look?.id]);
    async function storeMix(today, flatImage, kind="flat") {
      if (loading) return;
      setLoading(true);
      const id=uid();
      const lookId=flatImage ? kind+"-"+id : look ? "look-"+id : undefined;
      try {
        if (lookId) await saveFullImage(lookId,flatImage || look.image);
        const record={id,lookId,type:"mix",createdAt:Date.now(),title:(flatImage?(kind==="model"?"虛擬模特｜":"平面穿搭｜"):Array.isArray(look?.image)?"360° 試穿｜":"自選｜")+mixOccasion,outfit:currentOutfit};
        if (today) {
          const next=[{...record,woreAt:Date.now(),satisfaction:"",extra:{wearMode:"today"}},...timeline];
          if(!saveJson(K.TIMELINE,next))throw Error();
          setTimeline(next);
          setHubSub("diary");setTab("hub");window.scrollTo(0,0);
        } else {
          const next=[record,...favorites];
          if(!saveJson(K.FAVORITES,next))throw Error();
          setFavorites(next);if(!flatImage)setSavedMix(mixSignature);
        }
        return true;
      } catch {
        if(lookId) await deleteFullImage(lookId).catch(()=>{});
        alert("無法儲存，請確認本機空間。");
      } finally {setLoading(false);}
    }

    return (
      <div className="mix-layout">
        <SectionTitle
          title="自選搭配"
          right={
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button disabled={loading}
                style={styles.btn}
                onClick={() => {
                  setMixSlots({
                    innerId: null, topId: null, outerId: null, hatId: null,
                    bottomId: null, shoeId: null, accessoryIds: [], jewelryIds: [], bagIds: []
                  });
                }}
              >
                清空
              </button>
              <button style={styles.btnPrimary} onClick={runMixExplain} disabled={loading}>
                {loading ? "AI 分析中…" : "AI 解析搭配"}
              </button>
            </div>
          }
        />

        {selectedItems.length > 0 && (
          <div className="mix-preview">
            <Quality items={selectedItems} profile={profile} weather={getWeatherPack(mixWeatherMode)} prefs={localPrefs}/>
            {anchorSession?<button onClick={()=>setTab("stylist")}>回指定搭配</button>:
              <button onClick={()=>openAnchors(selectedItems,true)}>鎖定所選並搭配</button>}
            <div className="try-modes flat-modes" aria-label="預覽方式">
              <button disabled={loading} aria-pressed={flatMode} onClick={()=>setFlatMode(true)}>平面 2D</button>
              <button disabled={loading} aria-pressed={!flatMode && trySubject.model!=="spin"} onClick={()=>{
                if(["spin","photo"].includes(trySubject.model)){setTrySubject({model:"male",person:""});setTryLook(null);}
                setFlatMode(false);
              }}>虛擬模特</button>
              <button disabled={loading} aria-label="360° 數位分身試穿" aria-pressed={!flatMode && trySubject.model==="spin"} onClick={()=>{
                if(trySubject.model!=="spin"){setTrySubject({model:"spin",person:""});setTryLook(null);}
                setFlatMode(false);
              }}>360° 分身</button>
            </div>
            {flatMode ? <FlatLay key={outfitKey} draft={flatDraft} outfitKey={outfitKey} items={selectedItems} store={storeMix} busy={loading}/> :
            <TryOn store={storeMix} subject={trySubject} setSubject={setTrySubject} items={selectedItems} enabled={!!geminiKey} request={apiPostGemini}
              openAvatar={()=>setTab("spin")} save={()=>storeMix(false)} saved={savedMix===mixSignature}
              result={look?.image} busy={loading} setBusy={setLoading}
              update={image=>setTryLook(image?{image,key:outfitKey,id:uid()}:null)}
              wear={()=>storeMix(true)}/>}
            {!flatMode && <details><summary>手動調整人偶拼貼</summary><Studio items={selectedItems}/></details>}
            <button style={styles.btn} onClick={()=>setTab("spin")} disabled={loading}>管理 360° 數位分身</button>
            <details><summary>檢視搭配清單</summary>{OutfitPreviewBoard({ title: "搭配預覽", selectedItems })}</details>
            <div className="closet-actions">
              {!flatMode && (look || trySubject.person || trySubject.model==="spin") && !Array.isArray(look?.image) && <button style={styles.btnPrimary} disabled={loading || savedMix === mixSignature}
                onClick={()=>storeMix(false)}>{savedMix === mixSignature ? "已收藏" : "收藏搭配"}</button>}
              <button style={styles.btn} disabled={loading} onClick={() => { setHubSub("favorites"); setTab("hub"); }}>查看收藏</button>
            </div>
          </div>
        )}

        <div className="mix-options" inert={loading?"":undefined} style={styles.card}>
          <div style={{ fontWeight: 700, marginBottom: 10 }}>場合與天氣</div>
          <div style={{ display: "grid", gap: 10 }}>
            <select value={mixOccasion} onChange={(e) => setMixOccasion(e.target.value)} style={{ ...styles.input, width: "100%", fontSize: 16, padding: "14px 12px" }}>
              {["日常", "上班", "約會", "聚會", "戶外", "正式"].map((x) => (
                <option key={x} value={x}>{x}</option>
              ))}
            </select>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <button style={styles.chip(mixWeatherMode === "now")} onClick={() => setMixWeatherMode("now")}>今天</button>
              <button style={styles.chip(mixWeatherMode === "next")} onClick={() => setMixWeatherMode("next")}>明天</button>
            </div>
            <div style={{ border: "1px solid rgba(0,0,0,0.08)", borderRadius: 14, background: "rgba(255,255,255,0.75)", padding: 10 }}>
              <div style={{ fontSize: 13, color: "rgba(0,0,0,0.55)" }}>
                使用 {mixWeatherMode === "now" ? "現在" : "隔日"}天氣 · {weatherCodeMeta(getWeatherPack(mixWeatherMode).code, getWeatherPack(mixWeatherMode).feelsLikeC).icon} {weatherCodeMeta(getWeatherPack(mixWeatherMode).code, getWeatherPack(mixWeatherMode).feelsLikeC).text}
              </div>
              <div style={{ marginTop: 4, fontWeight: 700, fontSize: 14 }}>
                溫度 {getWeatherPack(mixWeatherMode).tempC ?? "--"}°C · 濕度 {getWeatherPack(mixWeatherMode).humidity ?? "--"}% · 體感 {getWeatherPack(mixWeatherMode).feelsLikeC ?? "--"}°C
              </div>
              {tempDropAlert ? <div style={{ marginTop: 6, fontSize: 12, color: "#b54708" }}>{tempDropAlert}</div> : null}
            </div>

          </div>
<div style={{ marginTop: 10, fontSize: 13, color: "rgba(0,0,0,0.55)" }}>
            配件、飾品和包包可多選。
          </div>
        </div>

        <div className="mix-groups" inert={loading?"":undefined}>
          <div style={styles.card}>
            <div style={{ fontWeight: 750, fontSize: 17, marginBottom: 10 }}>上半身</div>
            <div style={{ display: "grid", gridTemplateColumns: isPhone ? "1fr 1fr" : "repeat(4, minmax(0,1fr))", gap: 10 }}>
              {slotDefs.upper.map(renderSlot)}
            </div>
          </div>

          <div style={styles.card}>
            <div style={{ fontWeight: 750, fontSize: 17, marginBottom: 10 }}>下半身</div>
            <div style={{ display: "grid", gridTemplateColumns: isPhone ? "1fr 1fr" : "repeat(2, minmax(0,1fr))", gap: 10 }}>
              {slotDefs.lower.map(renderSlot)}
            </div>
          </div>

          <div style={styles.card}>
            <div style={{ fontWeight: 750, fontSize: 17, marginBottom: 10 }}>配件</div>
            <div style={{ display: "grid", gridTemplateColumns: isPhone ? "1fr" : "repeat(3, minmax(0,1fr))", gap: 10 }}>
              {slotDefs.acc.map(renderSlot)}
            </div>
          </div>

          <div className="picker" ref={pickerListRef} style={{ ...styles.card, border: isQuickFixMode ? "1px solid rgba(140,103,83,0.28)" : styles.card.border, boxShadow: isQuickFixMode ? "0 12px 30px rgba(140,103,83,0.14)" : styles.card.boxShadow }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <div style={{ fontWeight: 750 }}>候選清單：{currentDef.label}</div>
              <div style={{ fontSize: 13, color: "rgba(0,0,0,0.55)" }}>
                {currentDef.multi ? "可多選" : "單選，再點一次可取消"}
              </div>
            </div>

            <div style={{ marginTop: 8, display: "flex", gap: 8, flexWrap: "wrap" }}>
              {allSlotDefs.map((d) => (
                <button key={d.key} style={{ ...styles.chip(activePicker === d.key), fontSize: 14, padding: "10px 14px" }} onClick={() => setActivePicker(d.key)}>
                  {d.label}
                </button>
              ))}
            </div>

            <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <div style={{ fontSize: 12, fontWeight: 650, color: "rgba(0,0,0,0.55)" }}>排序</div>
              <button style={styles.chip(sortMode === "recommended")} onClick={() => setSortMode("recommended")}>最推薦</button>
              <button style={styles.chip(sortMode === "safe")} onClick={() => setSortMode("safe")}>最安全</button>
              <button style={styles.chip(sortMode === "style")} onClick={() => setSortMode("style")}>最有造型</button>
            </div>

            <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
              {pickerItems.map((x, idx) => {
                const picked = slotHas(currentDef, x.id);
                return (
                  <div
                    key={x.id}
                    onClick={() => onPickForSlot(currentDef, x.id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      borderRadius: 14,
                      border: picked ? "1px solid rgba(140,103,83,0.28)" : (isQuickFixMode && idx < 3 ? "1px solid rgba(140,103,83,0.18)" : "1px solid rgba(0,0,0,0.08)"),
                      background: picked ? "rgba(140,103,83,0.08)" : (isQuickFixMode && idx < 3 ? "rgba(140,103,83,0.04)" : "rgba(255,255,255,0.65)"),
                      padding: 10,
                      cursor: "pointer",
                      boxShadow: isQuickFixMode && idx === 0 ? "0 8px 18px rgba(140,103,83,0.10)" : "none"
                    }}
                  >
                    <img src={x.image} alt="" style={{ width: 64, height: 64, borderRadius: 14, objectFit: "cover" }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}><div style={{ fontWeight: 750, fontSize: 15, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.name}</div>{recentWornIds.has(x.id) ? <span style={{ fontSize: 11, fontWeight: 650, color: "rgba(0,0,0,0.55)", background: "rgba(0,0,0,0.05)", padding: "3px 8px", borderRadius: 999 }}>最近穿過</span> : null}</div>
                      <div style={{ fontSize: 13, color: "rgba(0,0,0,0.55)" }}>{x.category} · {x.location}</div>
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 750, color: picked ? "#794b37" : "rgba(0,0,0,0.45)" }}>
                      {picked ? (currentDef.multi ? "已加入" : "已選擇") : "點選"}
                    </div>
                  </div>
                );
              })}
              {pickerItems.length === 0 && (
                <div style={{ fontSize: 13, color: "rgba(0,0,0,0.5)", padding: "8px 0" }}>
                  尚無{currentDef.label}。<button style={styles.btn} onClick={openAdd}>新增單品</button>
                </div>
              )}
            </div>
          </div>


          <div style={styles.card}>
            <div style={{ fontWeight: 750, marginBottom: 8 }}>目前已選（{selectedItems.length} 件）</div>
            <div style={{ display: "grid", gap: 8 }}>
              {selectedItems.map((x) => (
                <div key={x.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: 8, borderRadius: 12, background: "rgba(0,0,0,0.03)" }}>
                  <img src={x.image} alt="" style={{ width: 42, height: 42, borderRadius: 10, objectFit: "cover" }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{x.name}</div>
                    <div style={{ fontSize: 13, color: "rgba(0,0,0,0.55)" }}>{x.category}</div>
                  </div>
                </div>
              ))}
              {selectedItems.length === 0 && (
                <div style={{ fontSize: 13, color: "rgba(0,0,0,0.5)" }}>尚未放入任何槽位。</div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  function renderStylistPage() {
    if(anchorSession) return <div style={{padding:contentPad}}><AnchorPage session={anchorSession} update={setAnchorSession} pool={closetFiltered} closet={closetSafe}
      ctx={{weather:styWeather,style:styStyle,occasion:styOccasion,profile,prefs:localPrefs,recent:recentWornIds}}
      mode={styWeatherMode} changeMode={setStyWeatherMode} changeStyle={setStyStyle} changeOccasion={setStyOccasion} zoom={handleViewFullImage}
      back={()=>setTab("closet")} close={()=>setAnchorSession(null)} save={saveAnchored}
      preview={items=>{setMixOccasion(styOccasion);setMixWeatherMode(styWeatherMode);setFlatMode(false);setTryLook(null);
        setTrySubject({model:profile.gender==="female"?"female":"male",person:""});startMixFromCloset(items,true);window.scrollTo(0,0);}}/></div>;
    const conditions=styWeather;
    const cold=isCold(conditions);
    const hot=isHot(conditions);
    const missing=missingLayers(styPool,conditions);
    const unknown=closetFiltered.filter(item=>thermalFit(item,conditions)==="unknown");
    const look=recommend(styPool,{weather:conditions,occasion:styOccasion,style:styStyle,
      profile,prefs:localPrefs,turn:styTurn,day:new Date().getDate()+(styWeatherMode==="next"?1:0),
      base:item=>scoreCandidateForSlot(item,{categories:[item.category]},{weather:conditions,occasion:styOccasion,recentIds:recentWornIds})});
    const suggested=look.items;
    async function mark(item,warmth) {
      setLoading(true);
      try {await saveCloset(closet.map(row=>row.id===item.id ? {...row,warmth} : row));}
      catch(err){alert(storageError(err));}
      finally{setLoading(false);}
    }
    return (
      <div style={{ padding: contentPad }}>
        <SectionTitle title="AI 造型師" />
        {closetFiltered.length>0&&<button className="solid" onClick={()=>openAnchors([])}>指定單品搭配</button>}
        {!cold && !hot && !styResult && !suggested.length && <SampleLooks/>}
        {(cold || hot || suggested.length>0) && <section className="review weather-look">
          <h3>本機搭配建議</h3>
          <p>{styOccasion} · {styStyle} · {conditions.feelsLikeC!=null?"體感 "+conditions.feelsLikeC+"°C":conditions.tempC!=null?"氣溫 "+conditions.tempC+"°C":"尚無氣溫資料"}</p>
          {cold && <div className="cold-note">
            <strong>保暖長袖 ＋ 厚長褲 ＋ 保暖外套</strong>
            <p>出門可加一件發熱內搭，搭配厚襪和包鞋。</p>
            {missing.length>0 && <b>還缺可確認的{missing.join("、")}，暫不推薦整套。</b>}
          </div>}
          {hot && <div className="cold-note">
            <strong>短袖上衣 ＋ 輕薄下著</strong>
            <p>{suggested.some(item=>item.category==="外套")?"薄外套可帶著，進冷氣房再穿。":"沒有確認過的薄外套，這次省略外套。"}</p>
            {missing.length>0 && <b>還缺可確認的{missing.join("、")}，暫不推薦整套。</b>}
          </div>}
          {!missing.length && <>
            <Quality items={suggested} profile={profile} weather={conditions} prefs={localPrefs}/>
            <OutfitCollage items={suggested} onZoom={handleViewFullImage}/>
            <p>{suggested.map(itemLabel).join(" ＋ ")}</p>
            {(learning.rules.length>0||learning.votes.length>0)&&<p>已套用 {learning.rules.length} 個教材關鍵詞、{learning.votes.length} 筆回饋。{suggested.filter(i=>learnedScore(i,learning,conditions)>0).map(itemLabel).join("、") || "目前沒有獲得加分的單品"}{suggested.some(i=>learnedScore(i,learning,conditions)>0)?"獲得偏好加分。":""}</p>}
            <Review look={look} change={()=>setStyTurn(t=>t+1)}/>
            <button className="solid" onClick={()=>startMixFromCloset(suggested)}>用這套試穿</button>
            <Feedback key={JSON.stringify([suggested.map(i=>i.id),conditions.feelsLikeC,conditions.tempC])} items={suggested} weather={conditions} uid={uid} notes={notes} commit={commitLearning}/>
          </>}
          {unknown.length>0 && <details open={!!missing.length}>
            <summary>確認衣物厚薄（{unknown.length} 件）</summary>
            <small>只需標記一次。可在「編輯與去背」更改。</small>
            <div className="warm-list">{unknown.map(item=><div key={item.id}>
              <img src={item.image} alt={itemLabel(item)}/>
              <div><strong>{itemLabel(item)}</strong>
              <div><button disabled={loading} onClick={()=>mark(item,"warm")}>{layers[item.category]}</button>
              <button disabled={loading} onClick={()=>mark(item,"light")}>{lightLayers[item.category]}</button></div></div>
            </div>)}</div>
          </details>}
        </section>}

        <StyleTools prefs={styPrefs} update={setStyPrefs} profile={profile} pool={styPool} recent={recentWornIds} look={look}/>
        <div style={{ marginTop: 10, ...styles.card }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
            <div style={{ fontWeight: 750 }}>場景與偏好</div>
            <button style={styles.btnGhost} onClick={runClosetGap} disabled={gapLoading}>{gapLoading ? "AI 分析中…" : "缺少單品 AI 建議"}</button>
          </div>
          <div style={{ display: "grid", gap: 10 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <select value={styOccasion} onChange={(e) => setStyOccasion(e.target.value)} style={{ ...styles.input, width: "100%", fontSize: 16, padding: "14px 12px" }}>
                {["日常", "上班", "約會", "聚會", "戶外", "正式"].map((x) => (
                  <option key={x} value={x}>{x}</option>
                ))}
              </select>
              <select value={styStyle} onChange={(e) => setStyStyle(e.target.value)} style={{ ...styles.input, width: "100%", fontSize: 16, padding: "14px 12px" }}>
                {["極簡", "街頭", "復古", "山系", "商務", "隨機"].map((x) => (
                  <option key={x} value={x}>{x}</option>
                ))}
              </select>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <button style={styles.chip(styWeatherMode === "now")} onClick={() => setStyWeatherMode("now")}>今天</button>
              <button style={styles.chip(styWeatherMode === "next")} onClick={() => setStyWeatherMode("next")}>明天</button>
            </div>
            <div style={{ border: "1px solid rgba(0,0,0,0.08)", borderRadius: 14, background: "rgba(255,255,255,0.75)", padding: 10 }}>
              <div style={{ fontSize: 13, color: "rgba(0,0,0,0.55)" }}>
                使用 {styWeatherMode === "now" ? "現在" : "隔日"}天氣 · {weatherCodeMeta(getWeatherPack(styWeatherMode).code, getWeatherPack(styWeatherMode).feelsLikeC).icon} {weatherCodeMeta(getWeatherPack(styWeatherMode).code, getWeatherPack(styWeatherMode).feelsLikeC).text}
              </div>
              <div style={{ marginTop: 4, fontWeight: 700, fontSize: 14 }}>
                溫度 {getWeatherPack(styWeatherMode).tempC ?? "--"}°C · 濕度 {getWeatherPack(styWeatherMode).humidity ?? "--"}% · 體感 {getWeatherPack(styWeatherMode).feelsLikeC ?? "--"}°C
              </div>
              {tempDropAlert ? <div style={{ marginTop: 6, fontSize: 12, color: "#b54708" }}>{tempDropAlert}</div> : null}
            </div>
            <button style={{ ...styles.btnPrimary, width: "100%", fontSize: 16, padding: "14px 16px" }} onClick={runStylist} disabled={loading || !!missing.length}>
              {missing.length ? "適合的單品不足" : loading ? "AI 搭配中…" : "用 Gemini 搭配"}
            </button>
          </div>
</div>

        {gapAdvice && (() => {
          const gapItems = normalizeGapItems(gapAdvice);
          const grouped = {
            high: gapItems.filter((x) => x.priorityWeight >= 3),
            mid: gapItems.filter((x) => x.priorityWeight === 2),
            low: gapItems.filter((x) => x.priorityWeight <= 1),
          };
          return (
          <div style={{ marginTop: 12, ...styles.card, border: "1px solid rgba(140,103,83,0.16)", background: "linear-gradient(180deg, rgba(140,103,83,0.05), rgba(255,255,255,0.82))" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontWeight: 750, fontSize: 17 }}>缺少單品 AI 建議</div>
                <div style={{ marginTop: 4, fontSize: 13, color: "rgba(0,0,0,0.55)" }}>AI 依目前衣櫥、收藏偏好與天氣做出的補強建議</div>
              </div>
              <button style={styles.btnGhost} onClick={runClosetGap} disabled={gapLoading}>{gapLoading ? "更新中…" : "重新分析"}</button>
            </div>
            <div style={{ marginTop: 10, fontSize: 14, color: "rgba(0,0,0,0.78)", lineHeight: 1.55 }}>{gapAdvice.summary || gapAdvice.wardrobeSummary || "AI 已完成分析。"}</div>

            {gapItems.length ? (
              <div style={{ marginTop: 12, display: "grid", gap: 12 }}>
                {[["優先補齊", grouped.high], ["第二批", grouped.mid], ["之後再補", grouped.low]].map(([label, arr]) => arr.length ? (
                  <div key={label} style={{ padding: 12, borderRadius: 14, background: "rgba(255,255,255,0.74)", border: "1px solid rgba(0,0,0,0.06)" }}>
                    <div style={{ fontWeight: 750 }}>{label}</div>
                    <div style={{ marginTop: 8, display: "grid", gap: 8 }}>
                      {arr.map((x, idx) => (
                        <div key={idx} style={{ padding: 10, borderRadius: 12, background: "rgba(140,103,83,0.04)", border: "1px solid rgba(140,103,83,0.10)" }}>
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                            <div style={{ fontWeight: 700 }}>{x.name}</div>
                            <div style={{ fontSize: 11, padding: "3px 8px", borderRadius: 999, background: "rgba(140,103,83,0.08)", color: "#794b37", fontWeight: 650 }}>{x.priorityLabel}</div>
                          </div>
                          <div style={{ marginTop: 4, fontSize: 13, color: "rgba(0,0,0,0.65)" }}>{x.reason}</div>
                          {x.alternatives.length ? <div style={{ marginTop: 6, fontSize: 12, color: "rgba(0,0,0,0.52)" }}>替代方向：{x.alternatives.join("、")}</div> : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null)}
              </div>
            ) : null}
            {Array.isArray(gapAdvice.quickWins) && gapAdvice.quickWins.length ? (
              <div style={{ marginTop: 12, padding: 12, borderRadius: 14, background: "rgba(255,255,255,0.72)", border: "1px solid rgba(0,0,0,0.06)" }}>
                <div style={{ fontWeight: 750 }}>短期可先做</div>
                <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                  {gapAdvice.quickWins.map((x, i) => <li key={i} style={{ marginBottom: 6, color: 'rgba(0,0,0,0.72)' }}>{x}</li>)}
                </ul>
              </div>
            ) : null}
          </div>
          );
        })()}

        {styResult && (
          <div style={{ marginTop: 12, ...styles.card }}>
            <SectionTitle
              title="推薦搭配"
              right={
                <button style={styles.btnPrimary} onClick={saveStylistToFavorite}>
                  收藏並穿這套
                </button>
              }
            />
            <OutfitPreviewBoard
              title="AI 結果示意圖"
              subtitle="AI 推薦單品的人物示意預覽（幫你先看整體感）。"
              outfit={styResult.outfit}
            />
            <div style={{ marginTop: 10 }}>{renderOutfit(styResult.outfit)}</div>

            {(styResult.why || []).length ? (
              <div style={{ marginTop: 12 }}>
                <div style={{ fontWeight: 750, marginBottom: 6 }}>搭配理由</div>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {(styResult.why || []).map((x, i) => (
                    <li key={i} style={{ marginBottom: 6, color: "rgba(0,0,0,0.78)" }}>{x}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {(styResult.tips || []).length ? (
              <div style={{ marginTop: 12 }}>
                <div style={{ fontWeight: 750, marginBottom: 6 }}>小撇步</div>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {(styResult.tips || []).map((x, i) => (
                    <li key={i} style={{ marginBottom: 6, color: "rgba(0,0,0,0.78)" }}>{x}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )}
      </div>
    );
  }

  function itemsFor(outfit){
    return getOutfitItemIds(outfit).map(getItemById).filter(Boolean);
  }

  function HubPage() {
    return <>
      <header className="page-heading">
        <h1>穿搭誌</h1>
        <button className="solid" onClick={()=>setTab("mix")}>新增搭配</button>
      </header>
      <div className="switch">
        {[["favorites","收藏"],["diary","穿搭日曆"],["learn","風格教材"]].map(([key,label])=>
          <button key={key} aria-pressed={hubSub===key} onClick={()=>{if(key==="learn"){setAcademyTab(1);setTab("academy");}else setHubSub(key);}}>{label}</button>)}
      </div>
      {hubSub==="favorites"?FavoritesPanel():DiaryPanel()}
    </>;
  }

  function FavoritesPanel() {
    if(!favorites.length) return <div className="empty-view">
      <SampleLooks/>
      <strong>還沒有收藏的搭配</strong>
      <button className="solid" onClick={()=>setTab("mix")}>開始搭配</button>
    </div>;
    return <div className="outfits">
      {favorites.map(f=><article key={f.id}>
        {f.lookId ? <SavedLook id={f.lookId} fallback={<OutfitCollage items={itemsFor(f.outfit)} onZoom={handleViewFullImage}/>}/> : <OutfitCollage items={itemsFor(f.outfit)} onZoom={handleViewFullImage}/>}
        <h3>{f.title}</h3><small>{fmtDate(f.createdAt)}</small>
        <div className="action-row">
          <button className="solid" onClick={()=>wearFavoriteNow(f,{source:"favorite"})}>今天穿這套</button>
          <button className="circle" aria-label="刪除收藏" onClick={()=>deleteFavorite(f.id)}><Trash2/></button>
        </div>
        <details><summary>搭配單品</summary>{renderOutfit(f.outfit)}</details>
      </article>)}
    </div>;
  }

  function DiaryPanel() {
    return (
      <div style={{ marginTop: 12 }}>


        {mixExplainResult && (
          <div style={{ marginTop: 12, ...styles.card, border: "1px solid rgba(16,185,129,0.18)", background: "linear-gradient(180deg, rgba(16,185,129,0.06), rgba(255,255,255,0.82))" }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontWeight: 750, fontSize: 17 }}>造型師回饋已完成</div>
                <div style={{ marginTop: 4, fontSize: 13, color: "rgba(0,0,0,0.55)" }}>{mixExplainResult.styleName || "自選搭配"}</div>
              </div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#047857", background: "rgba(16,185,129,0.10)", padding: "6px 10px", borderRadius: 999 }}>適合度 {Math.round((Number(mixExplainResult.compatibility || 0.7))*100)}%</div>
            </div>
            <div style={{ marginTop: 10, fontSize: 14, lineHeight: 1.55, color: "rgba(0,0,0,0.78)" }}>{mixExplainResult.summary || "AI 已完成解析。"}</div>
            <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
              {buildMixQuickFixActions(mixExplainResult).map((a) => (
                <button key={a.key} style={styles.btnGhost} onClick={() => { setActivePicker(a.key); setQuickFixTarget(a.key); }}> {a.label} </button>
              ))}
            </div>
            <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button style={styles.btn} onClick={() => setShowMixOverlay(true)}>看完整回饋</button>
              <button style={styles.btnPrimary} onClick={saveMixExplainToFavorite}>收藏這套</button>
              {quickFixTarget ? <button style={styles.btn} onClick={runMixExplain} disabled={loading}>{loading ? "重新分析中…" : "修正後重新 AI 解析"}</button> : null}
            </div>
          </div>
        )}
        <div style={{ marginTop: 12, display: "grid", gap: 12 }}>
          <Week entries={timeline} itemsFor={itemsFor} render={t=>(
            <div key={t.id} style={styles.card}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <div>
                  <div style={{ fontWeight: 750 }}>{t.title}</div>
                  <div style={{ fontSize: 13, color: "rgba(0,0,0,0.55)", marginTop: 4 }}>
                    {[fmtDate(t.createdAt), t.styleName, t.woreAt ? "已穿著" : "已收藏"].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <button style={styles.btn} onClick={() => deleteTimeline(t.id)} aria-label="刪除"><Trash2 size={16}/></button>
              </div>
              {t.lookId ? <SavedLook id={t.lookId} fallback={<OutfitCollage items={itemsFor(t.outfit)} onZoom={handleViewFullImage}/>}/> : <OutfitCollage items={itemsFor(t.outfit)} onZoom={handleViewFullImage}/>}
              <details><summary>這套穿搭的單品</summary>{renderOutfit(t.outfit)}</details>
              <Feedback entry={t.id} items={itemsFor(t.outfit)} weather={{tempC:t.extra?.tempC}} uid={uid} notes={notes} commit={commitLearning}/>
              <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <div style={{ fontSize: 12, fontWeight: 650, color: "rgba(0,0,0,0.55)" }}>穿後感受</div>
                {["滿意", "普通", "不滿意"].map((label) => (
                  <button key={label} style={styles.chip(t.satisfaction === label)} onClick={() => markTimelineSatisfaction(t.id, label)}>{label}</button>
                ))}
              </div>
            </div>
          )}/>
          <WearReview monthly items={closetSafe} timeline={timeline} getIds={getOutfitItemIds}/>
        </div>
      </div>
    );
  }

  function SettingsPage() {
    return (
      <div style={{ padding: contentPad }}>
        <header className="page-heading"><h1>設定</h1><small>{version?.appVersion} {version?.git?.commit?.slice(0,7)}</small></header>
        {!deviceKey&&<BackupPanel catalog={catalog} styles={styles}/>}
        <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: isPhone ? "1fr" : "1.2fr 1fr", gap: 12 }}>
          <div style={styles.card}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <div style={{ fontWeight: 750 }}>Gemini API 金鑰</div>
              <button style={styles.btn} onClick={() => setShowKeyEditor(v => !v)}>{showKeyEditor ? "收合" : (geminiKey ? "已設定" : "設定")}</button>
            </div>
            <div style={{ marginTop: 6, fontSize: 12, color: "rgba(0,0,0,0.6)" }}>目前：{maskedKey(geminiKey)}</div>
            {showKeyEditor && (
              <div style={{ marginTop: 8, display: "grid", gap: 8 }}>
                <input type="password" style={styles.input} value={geminiDraftKey} onChange={(e) => setGeminiDraftKey(e.target.value)} placeholder="貼上你的 Gemini API Key" />
                <div style={{ display: "flex", gap: 8 }}>
                  <button style={styles.btnPrimary} onClick={saveGeminiKey}>儲存</button>
                  <button style={styles.btn} onClick={() => { try { localStorage.removeItem(K.GEMINI_KEY); localStorage.removeItem(K.GEMINI_OK); localStorage.setItem(K.GEMINI_KEY, ""); } catch {} geminiKeyRef.current = ""; setGeminiDraftKey(""); setGeminiKey(""); }}>清除</button>
                </div>
                <div style={{ fontSize: 11, color: "rgba(0,0,0,0.55)" }}>金鑰只存在你的裝置瀏覽器，不會放在 Vercel。</div>
              </div>
            )}
          </div>

          <div style={styles.card}>
            <div style={{ fontWeight: 750, marginBottom: 8 }}>城市設定</div>
            <div style={{ display: "grid", gap: 8 }}>
              <div style={styles.segmentWrap}>
                {["全部", "台北", "新竹", ...customCities.filter((c) => !["台北", "新竹"].includes(c))].slice(0, 8).map((x) => (
                  <button key={x} style={styles.chip(location === x)} onClick={() => handleCitySearch(x)}>{x}</button>
                ))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8 }}>
                <input
                  style={styles.input}
                  value={cityDraft}
                  onChange={(e) => setCityDraft(e.target.value)}
                  placeholder="輸入城市：桃園 / 台南 / 屏東…"
                  onKeyDown={(e) => { if (e.key === "Enter") handleCitySearch(cityDraft); }}
                />
                <button style={styles.btnPrimary} onClick={() => handleCitySearch(cityDraft)} disabled={weatherLoading}>查詢</button>
              </div>
              <div style={{ fontSize: 11, color: "rgba(0,0,0,0.55)" }}>輸入新城市後按查詢，會自動加入上方快捷城市。</div>
            </div>

            <div style={{ fontWeight: 750, marginTop: 14 }}>天氣</div>
            <div role="status" style={{ marginTop: 8, fontSize: 14 }}>
              {weatherLoading ? "查詢中…" : weather.error ? `${weatherDisplayCity} · ${weather.error}` : <>
                {weatherCodeMeta(weather.now.code, weather.now.feelsLikeC).icon} {weatherDisplayCity} · 氣溫 {weather.now.tempC ?? "--"}°C · 體感 {weather.now.feelsLikeC ?? "--"}°C
                <div style={{ marginTop: 6, fontSize: 12, color: "#76685e" }}>濕度 {weather.now.humidity ?? "--"}% · {weatherInfo}</div>
              </>}
            </div>
            <button style={{ ...styles.btnGhost, marginTop: 8 }} onClick={detectWeatherAuto} disabled={weatherLoading}>{weatherLoading ? "定位中…" : "重新抓天氣"}</button>
          </div>
        </div>

        <div style={{ marginTop: 12, ...styles.card }}>
          <div style={{ fontWeight: 750, marginBottom: 8 }}>身形與穿衣偏好</div>

          {/* 1. 性別（最前面） */}
          <div style={{ marginBottom: 10 }}>
            <div style={styles.label}>性別</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                style={styles.chip(profile.gender === "male")}
                onClick={() => setProfile({ ...profile, gender: "male", bodyType: ["H型", "倒三角形", "矩形", "圓形(O型)", "梨形"].includes(profile.bodyType) ? profile.bodyType : "H型" })}
              >
                男
              </button>
              <button
                style={styles.chip(profile.gender === "female")}
                onClick={() => setProfile({ ...profile, gender: "female", bodyType: ["沙漏型", "梨形", "倒三角形", "H型", "蘋果型"].includes(profile.bodyType) ? profile.bodyType : "沙漏型" })}
              >
                女
              </button>
              <button
                style={styles.chip(profile.gender === "other")}
                onClick={() => setProfile({ ...profile, gender: "other", bodyType: profile.bodyType || "H型" })}
              >
                其他
              </button>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: isPhone ? "1fr 1fr" : "repeat(4, minmax(0,1fr))", gap: 10 }}>
            {/* 2. 身高（原生 select，手機會是滾輪式） */}
            <div>
              <div style={styles.label}>身高（cm）</div>
              <select
                style={styles.input}
                value={Number(profile.height || 175)}
                onChange={(e) => setProfile({ ...profile, height: Number(e.target.value) })}
              >
                {Array.from({ length: 81 }, (_, i) => 140 + i).map((h) => (
                  <option key={h} value={h}>{h} cm</option>
                ))}
              </select>
            </div>

            {/* 3. 體重（0.5kg 一格） */}
            <div>
              <div style={styles.label}>體重（kg）</div>
              <select
                style={styles.input}
                value={Number(profile.weight || 70)}
                onChange={(e) => setProfile({ ...profile, weight: Number(e.target.value) })}
              >
                {Array.from({ length: 231 }, (_, i) => (35 + i * 0.5)).map((w) => (
                  <option key={w} value={w}>{w.toFixed(1)} kg</option>
                ))}
              </select>
            </div>

            {/* 4. 身形類型 */}
            <div style={{ gridColumn: isPhone ? "1 / -1" : "span 2" }}>
              <div style={styles.label}>身形類型</div>
              <select
                value={profile.bodyType || "H型"}
                onChange={(e) => setProfile({ ...profile, bodyType: e.target.value })}
                style={styles.input}
              >
                {(profile.gender === "female"
                  ? ["沙漏型", "梨形", "倒三角形", "H型", "蘋果型"]
                  : profile.gender === "male"
                  ? ["H型", "倒三角形", "矩形", "圓形(O型)", "梨形"]
                  : ["H型", "倒三角形", "梨形", "沙漏型", "圓形(O型)"]
                ).map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            </div>

            {/* 5. 其他進階 */}
            <div><div style={styles.label}>版型偏好</div><select style={styles.input} value={profile.fitPreference || "合身"} onChange={(e)=>setProfile({...profile, fitPreference:e.target.value})}><option>合身</option><option>寬鬆</option><option>修身</option><option>舒適</option></select></div>
            <div><div style={styles.label}>審美重點</div><select style={styles.input} value={profile.aestheticFocus || "俐落"} onChange={(e)=>setProfile({...profile, aestheticFocus:e.target.value})}><option>俐落</option><option>顯瘦</option><option>比例</option><option>氣質</option><option>可愛</option><option>中性</option></select></div>

            {profile.gender === "female" ? (
              <>
                <div><div style={styles.label}>胸圍 cm</div><input style={styles.input} value={profile.chest || ""} onChange={(e)=>setProfile({...profile, chest:e.target.value})} type="number" inputMode="decimal" /></div>
                <div><div style={styles.label}>腰圍 cm</div><input style={styles.input} value={profile.waist || ""} onChange={(e)=>setProfile({...profile, waist:e.target.value})} type="number" inputMode="decimal" /></div>
                <div><div style={styles.label}>臀圍 cm</div><input style={styles.input} value={profile.hip || ""} onChange={(e)=>setProfile({...profile, hip:e.target.value})} type="number" inputMode="decimal" /></div>
              </>
            ) : (
              <>
                <div><div style={styles.label}>肩寬 cm</div><input style={styles.input} value={profile.shoulder || ""} onChange={(e)=>setProfile({...profile, shoulder:e.target.value})} type="number" inputMode="decimal" /></div>
                <div><div style={styles.label}>腰圍 cm</div><input style={styles.input} value={profile.waist || ""} onChange={(e)=>setProfile({...profile, waist:e.target.value})} type="number" inputMode="decimal" /></div>
                <div><div style={styles.label}>臀圍 cm</div><input style={styles.input} value={profile.hip || ""} onChange={(e)=>setProfile({...profile, hip:e.target.value})} type="number" inputMode="decimal" /></div>
              </>
            )}
          </div>
          <div style={{ marginTop: 10, fontSize: 13, color: "rgba(0,0,0,0.55)" }}>
            身高/體重使用原生選單（手機上會是滾輪式選擇）。AI 造型師會依照性別、身形與審美重點調整建議。資料僅存在本機。
          </div>
        </div>
      </div>
    );
  }


  
    function openBatchPicker() {
    setAddErr("");
    setCatFilter("全部");
    setClosetQuery("");
    setAddOpen(true);
    setAddStage("batch");
    setTimeout(() => {
      try { if (fileMultiRef.current) fileMultiRef.current.click(); }
      catch (e) { setAddErr(`無法開啟批量匯入：${e?.message || "未知錯誤"}`); }
    }, 0);
  }

async function onPickFilesBatch(files) {
    const list = Array.from(files || []);
    if (!list.length) return;

    let useAI = Boolean(getActiveGeminiKey()) && window.confirm("傳送這批照片給 Gemini 辨識？請先確認免費額度。取消即可使用本機分類和取色。");

    setCatFilter("全部");
    setClosetQuery("");
    setAddOpen(true);
    setAddStage("batch");
    setAddDraft(null);
    setAddErr("");
    batchCancelRef.current = false;

    let batchCatalog = catalog;
    let localCount = 0;
    let aiUnavailable = false;
    let success = 0;
    let failed = 0;
    let firstError = "";
    const created = [];

    setBatchProgress({
      total: list.length,
      current: 0,
      success: 0,
      failed: 0,
      running: true,
      cancelled: false,
      firstError: "",
      currentName: ""
    });

    for (let i = 0; i < list.length; i++) {
      if (batchCancelRef.current) break;

      const f = list[i];
      setBatchProgress((p) => p ? ({
        ...p,
        current: i + 1,
        currentName: f.name,
        success,
        failed,
        running: true,
        cancelled: false,
        firstError: firstError || p.firstError || ""
      }) : p);

      try {
        const originalBase64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = reject;
          reader.readAsDataURL(f);
        });

        if (batchCancelRef.current) break;

        const thumbBase64 = await compressImage(originalBase64, 180, 0.5);
        if (batchCancelRef.current) break;
        setAddImage(thumbBase64);

        // Recognition is optional. Stop sending this batch after the first failure.
        let j = {};
        if (useAI) {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 20000);
          try {
            const imageDataUrl = await compressImage(originalBase64, 1200, 0.85);
            if (batchCancelRef.current) break;
            const result = await apiPostGemini({ task: "vision", imageDataUrl }, controller.signal);
            if (result?.error || typeof result?.name !== "string" || !result.name.trim()) {
              throw new Error("辨識結果不完整");
            }
            j = result;
          } catch {
            useAI = false;
            aiUnavailable = true;
          } finally {
            clearTimeout(timer);
          }
        }
        if (batchCancelRef.current) break;

        const id = uid();
        const item = normalizeItem({
          id,
          image: thumbBase64,
          ...await suggestItem(f,j,originalBase64),
          style: j.style || "極簡",
          material: j.material || "未知",
          thickness: Number(j.thickness || 3),
          temp: j.temp || { min: 15, max: 25 },
          notes: j.notes || "",
          confidence: j.confidence ?? 0,
          aiMeta: j._meta || null,
          location: location === "全部" ? "台北" : location,
          createdAt: Date.now() + i,
          season: j.season || "四季",
          formality: j.formality || "休閒",
        });
        batchCatalog = await saveCloset([...created,item,...closet],[{id,image:originalBase64}],batchCatalog);
        created.push(item);
        if (!useAI) localCount += 1;
        success += 1;
      } catch (e) {
        console.error("batch import failed", f?.name, e);
        failed += 1;
        const reason = storageError(e);
        if (!firstError) firstError = reason;
      }

      setBatchProgress((p) => p ? ({
        ...p,
        current: i + 1,
        currentName: f.name,
        success,
        failed,
        running: true,
        cancelled: false,
        firstError: firstError || p.firstError || ""
      }) : p);

      // 給 UI 一點喘息，避免手機大量圖片時卡死
      if ((i + 1) % 3 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    const cancelled = !!batchCancelRef.current;

    if (created.length) {
      setAddImage(created[0].image || null);
    }

    setBatchProgress((p) => ({
      total: list.length,
      current: cancelled ? (p?.current || 0) : list.length,
      success,
      failed,
      aiUnavailable,
      localCount,
      running: false,
      cancelled,
      firstError: firstError || (p?.firstError ?? ""),
      currentName: ""
    }));

    if (!created.length) {
      const baseMsg = cancelled ? "批量匯入已中止，未新增任何單品。" : "批量匯入失敗";
      setAddErr(firstError ? `${baseMsg}（首筆錯誤：${firstError}）` : baseMsg);
      return;
    }

    if (failed > 0) {
      setAddErr(`批量匯入完成：成功 ${success} / 失敗 ${failed}${firstError ? `（首筆錯誤：${firstError}）` : ""}`);
    } else if (cancelled) {
      setAddErr(`批量匯入已中止：成功 ${success} / ${list.length}`);
    } else {
      setAddErr(`批量匯入完成：${success}/${list.length} 件`);
      // 保留結果面板，方便確認統計與除錯；由使用者自行關閉
    }
  }

return (
  <ErrorBoundary>
  <div className={"wardrobe-shell"+(embedded?" space-frame":"")}>
      <Navigation tab={tab} go={key=>{if(key==="academy")setAcademyTab(0);setAddOpen(false); setTab(key);}}
        disabled={loading || batchProgress?.running} city={location==="全部"?"全部地點":location}
        temperature={weather?.now?.tempC}>{weatherMenu()}</Navigation>
      <div className="canvas">
      <div className="add-screen" style={{ display: addOpen ? "block" : "none" }}>
        <SectionTitle
          title="新衣入庫"
          right={
            <button style={styles.btnGhost} disabled={loading || batchProgress?.running} onClick={() => setAddOpen(false)}>關閉</button>
          }
        />

        <input
          type="file"
          accept="image/*"
          ref={fileRef}
          style={{ display: "none" }}
          onChange={(e) => {
            if (e.target.files && e.target.files[0]) {
              onPickFile(e.target.files[0]);
            }
            e.target.value = "";
          }}
        />
        <input
          type="file"
          accept="image/*"
          multiple
          ref={fileMultiRef}
          style={{ display: "none" }}
          onChange={(e) => {
            if (e.target.files && e.target.files.length) onPickFilesBatch(e.target.files);
            e.target.value = "";
          }}
        />

        {addErr && (() => {
          const msg = String(addErr || "");
          const isSuccess = msg.startsWith("批量匯入完成");
          const isManual = msg.startsWith("可手動入庫");
          const isInfo = isSuccess || isManual || msg.startsWith("批量匯入已中止");
          return (
            <div
              style={{
                marginTop: 12,
                padding: 12,
                borderRadius: 14,
                background: isInfo ? "rgba(16,185,129,0.07)" : "rgba(255,0,0,0.05)",
                border: isInfo ? "1px solid rgba(16,185,129,0.22)" : "1px solid rgba(255,0,0,0.15)",
              }}
            >
              <div style={{ fontWeight: 750, color: isInfo ? "#0f766e" : "red" }}>
                {isSuccess ? "匯入完成" : isManual ? "手動入庫" : msg.startsWith("批量匯入已中止") ? "已中止" : "發生錯誤"}
              </div>
              <div style={{ fontSize: 13, color: "rgba(0,0,0,0.75)", marginTop: 6 }}>{msg}</div>
            </div>
          );
        })()}

        {batchProgress && (
          <div style={{ marginTop: 12, padding: 12, borderRadius: 14, background: "rgba(0,0,0,0.03)", border: "1px solid rgba(0,0,0,0.08)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <div style={{ fontWeight: 700 }}>批量匯入進度</div>
              {batchProgress.running && (
                <button
                  style={{ ...styles.btnGhost, padding: "6px 10px", minHeight: 32 }}
                  onClick={() => {
                    batchCancelRef.current = true;
                    setBatchProgress((p) => p ? { ...p, cancelled: true } : p);
                  }}
                >
                  中止
                </button>
              )}
            </div>
            <div style={{ marginTop: 8, fontSize: 13, color: "rgba(0,0,0,0.75)" }}>
              {batchProgress.current}/{batchProgress.total}
              {batchProgress.currentName ? ` · ${batchProgress.currentName}` : ""}
            </div>
            <div style={{ marginTop: 8, height: 8, background: "rgba(0,0,0,0.08)", borderRadius: 999, overflow: "hidden" }}>
              <div style={{
                width: `${batchProgress.total ? Math.min(100, Math.round((batchProgress.current / batchProgress.total) * 100)) : 0}%`,
                height: "100%",
                background: batchProgress.cancelled ? "#999" : "#805e50"
              }} />
            </div>
            <div style={{ marginTop: 8, display: "flex", flexWrap: "wrap", gap: 8, fontSize: 12, color: "rgba(0,0,0,0.7)" }}>
              <span>成功 {batchProgress.success}</span>
              <span>失敗 {batchProgress.failed}</span>
              <span>{batchProgress.running ? "處理中" : (batchProgress.cancelled ? "已中止" : "已完成")}</span>
            </div>
            {batchProgress.localCount > 0 && (
              <p role="status" style={{fontSize:13,lineHeight:1.6}}>
                {batchProgress.aiUnavailable ? "AI 辨識未完成，已改用本機匯入。" : ""}
                {batchProgress.localCount} 件已在本機分析照片與檔名，請確認品名與分類。
              </p>
            )}
            {!!batchProgress.firstError && (
              <div style={{ marginTop: 8, fontSize: 12, color: "#b42318" }}>
                首筆失敗原因：{batchProgress.firstError}
              </div>
            )}
          </div>
        )}

        {!addImage && (
          <div style={{ marginTop: 12, ...styles.card }}>
            <div style={{ fontWeight: 750, marginBottom: 8 }}><ImagePlus size={32}/> 加入衣物照片</div>
            <div style={{ fontSize: 13, color: "rgba(0,0,0,0.65)", lineHeight: 1.5 }}>
              {geminiKey ? "可選用 Gemini 依照片自動命名及分類，或留在本機依照片、檔名與主色建議。" : "本機依照片、檔名與主色建議名稱及分類。要辨識更多細節，可在設定啟用 Gemini。"}
            </div>
            <div style={{ marginTop: 12 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button style={styles.btnPrimary} disabled={loading || batchProgress?.running} onClick={() => fileRef.current?.click()}>選擇照片</button><button style={styles.btn} disabled={loading || batchProgress?.running} onClick={openBatchImport}>批量匯入（多張）</button></div>
            </div>
          </div>
        )}

        {addDraft && (
          <section className="ghost-photo" aria-label="衣物照片處理">
            <QuickCut disabled={loading} onBusy={setLoading} source={()=>addOriginal}
              onApply={({image})=>useProcessedPhoto(image)}/>
            <RemoveBackground key={addDraft.id} disabled={loading} source={()=>addOriginal}
              onApply={url=>useProcessedPhoto(url)}/>
            {ghostImage ? (
              <div className="ghost-photo-options" role="group" aria-label="選擇入庫照片">
                {[
                  [false, "使用原圖", addOriginal],
                  [true, "使用處理圖", ghostImage],
                ].map(([enhanced, label, source]) => (
                  <button key={label} type="button" aria-pressed={useGhostImage === enhanced} disabled={loading}
                    onClick={() => setUseGhostImage(enhanced)}>
                    <img src={source} alt={label} />
                    <span>{label}{useGhostImage === enhanced ? "（已選）" : ""}</span>
                  </button>
                ))}
              </div>
            ) : null}
            {reconstructionControls(false)}
            {generatedMode&&<p>處理圖為 AI 合成 · {generatedMode}</p>}
            {ghostImage && <p>請確認印花、鈕扣和剪裁是否符合原衣。使用處理圖時，衣櫥也會保留原圖。</p>}
            {ghostError && <p role="alert">{ghostError}</p>}
          </section>
        )}

        {addImage && (
          <div className="upload-review">
            {!ghostImage && <img src={addImage} alt="上傳的衣物" style={{ width: 132, height: 132, borderRadius: 18, objectFit: "cover", border: "1px solid rgba(0,0,0,0.10)" }} />}
            {addDraft ? (
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <input style={{ ...styles.input, flex: 1 }} value={addDraft.name} onChange={(e) => setAddDraft({ ...addDraft, ...rename(addDraft,e.target.value) })} aria-label="單品名稱" placeholder="單品名稱" />
                </div>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
                  <label className="color-input">主色<input type="color" value={/^#[a-f0-9]{6}$/i.test(addDraft.colors?.dominant)?addDraft.colors.dominant:"#888888"}
                    onChange={e=>setAddDraft({...addDraft,...applyFields(addDraft,{colors:{...addDraft.colors,dominant:e.target.value}})})}/></label>
                  <select style={{ ...styles.input, flex: 1 }} aria-label="存放地點" value={addDraft.location} onChange={(e) => setAddDraft({ ...addDraft, location: e.target.value })}>
                    {["台北", "新竹", ...customCities.filter((c) => !["台北","新竹"].includes(c))].map((x) => (
                      <option key={x} value={x}>{x}</option>
                    ))}
                  </select>
                </div>
                <small role="status">{addDraft.category==="待分類"?"尚未辨識成功。試試「一鍵摳圖」，去背後會重新命名及分類。" :addDraft.manualCategory?"已套用你選擇的分類。":addDraft.autoName?"已依照片建議品名與分類，請確認。":"可修改品名或手動選擇分類。"}</small>
                <ItemFields value={addDraft} change={patch=>setAddDraft(d=>({...d,...applyFields(d,patch)}))}/>
                <div style={{ marginTop: 8 }}>
                  <button style={{ ...styles.btnPrimary, width: "100%" }} onClick={confirmAdd} disabled={loading}>✓ 確認入庫</button>
                </div>
              </div>
            ) : loading ? (
              <div style={{ flex: 1, paddingTop: 10 }}>
                <div style={{ fontWeight: 750, fontSize: 16 }}>{addStage === "compress" ? "圖片處理中..." : "AI 智能分析中..."}</div>
                <div style={{ fontSize: 13, color: "rgba(0,0,0,0.55)", marginTop: 4 }}>正在辨識衣物種類與主色，首次載入本機模型需要一些時間。</div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      <div className={"screen screen-"+tab} style={{ display: addOpen ? "none" : "block" }}>
        {tab === "cutout" && <CutoutDesk onBusy={setLoading} back={()=>setTab("closet")} save={storePieces}/>}
        {tab === "stats" && <>
          <Evolution items={closetSafe} timeline={timeline} getIds={getOutfitItemIds}/>
          <Statistics items={closetSafe} timeline={timeline} getIds={getOutfitItemIds}/>
          <WearReview items={closetSafe} timeline={timeline} getIds={getOutfitItemIds} choose={item=>startMixFromCloset([item])}/>
        </>}
        {tab==="today"&&<Daily recentIds={recentWornIds} closet={closetSafe} pool={closetFiltered} weather={getWeatherPack()} profile={profile} prefs={localPrefs} open={setTab}
          savedIds={favorites.map(f=>getOutfitItemIds(f.outfit))}
          wornIds={timeline.filter(t=>t.woreAt&&Math.floor((Number(t.woreAt)+28800000)/86400000)===Math.floor((Date.now()+28800000)/86400000)).map(t=>getOutfitItemIds(t.outfit))}
          save={saveDaily} feedback={{notes,commit:commitLearning,uid}}
          tryOn={items=>{setFlatMode(false);setTrySubject({model:"male",person:""});setTryLook(null);startMixFromCloset(items);}}/>}
        {tab === "closet" && renderCloset()}
        {tab === "spin" && <Turntable
          hasOutfit={getMixSelectedIds().length>0}
          onReset={()=>{
            setPickForSpin(false);setTryLook(null);setTrySubject({model:"male",person:""});
            deleteFullImage(draftKey).catch(()=>{});
          }}
          onChoose={()=>{
            setFlatMode(false);setTrySubject({model:"spin",person:""});setTryLook(null);
            setPickForSpin(true);setSelectedIds([]);setCatFilter("全部");setClosetQuery("");setTab("closet");
          }}
          onReturn={()=>{setFlatMode(false);setTrySubject({model:"spin",person:""});setTryLook(null);setTab("mix");}}/>}
        {tab === "mix" && renderMix()}
        {tab === "stylist" && renderStylistPage()}
        {tab==="academy"&&<div style={{padding:contentPad}}><Academy initial={academyTab} notes={notes} commit={commitLearning} uid={uid}
          pool={closetFiltered} weather={getWeatherPack("now")} analyze={apiPostGemini} compress={compressImage}
          open={items=>{setStyWeatherMode("now");openAnchors(items);}}
          stylist={()=>{setAnchorSession(null);setStyTurn(0);setTab("stylist");window.scrollTo(0,0);}}
          hasKey={!!geminiKey} busy={loading} setBusy={setLoading}/></div>}
        {tab === "hub" && <HubPage />}
        <Muse normalize={normalizeItem} data={museData} receive={receiveMuse} visible={tab==="settings"} catalog={catalog} save={saveCloset} blocked={loading||batchProgress?.running||addOpen||!!editDraft}/>
        {tab === "settings" && SettingsPage()}
      </div>

      </div>
      {editOpen && editDraft && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9000,
            background: "rgba(0,0,0,0.28)",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
          }}
          onClick={() => {
            if(loading) return; setEditOpen(false);
            setEditDraft(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 720, maxHeight:"88vh", overflowY:"auto",
              background: "#fff",
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              padding: 14,
              boxShadow: "0 -8px 30px rgba(0,0,0,0.12)",
            }}
          >
            <div style={{ width: 44, height: 4, borderRadius: 999, background: "rgba(0,0,0,0.12)", margin: "0 auto 10px" }} />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <div style={{ fontWeight: 750, fontSize: 16 }}>編輯單品</div>
              <button
                style={styles.btnGhost}
                onClick={() => {
                  if(loading) return; setEditOpen(false);
                  setEditDraft(null);
                }}
              >
                取消
              </button>
            </div>

            <div style={{ display: "grid", gap: 10 }}>
              <label className="color-input">單品主色<input type="color" value={/^#[a-f0-9]{6}$/i.test(editDraft.color)?editDraft.color:"#888888"}
                onChange={e=>setEditDraft({...editDraft,color:e.target.value})}/></label>
              {editDraft.recognizing && <small role="status">正在本機重新辨識照片…</small>}
              <img className="photo-check" alt="單品預覽" src={editDraft.photo || getItemById(editDraft.id)?.image}/>
              <button style={styles.btnGhost} disabled={loading||editDraft.recognizing} onClick={recheckItem}>重新辨識品名與分類</button>
              {editDraft.recognitionError && <small role="status">{editDraft.recognitionError}</small>}
              {editDraft.recognition && <div className="review">
                <p>{editDraft.recognition.name} · {[editDraft.recognition.category,editDraft.recognition.subcategory].filter(Boolean).join(" → ")}</p>
                <button style={styles.btnGhost} disabled={loading} onClick={()=>setEditDraft(d=>({
                  ...d,...d.recognition,autoName:false,manualCategory:true,typeCleared:false,
                  warmth:d.category===d.recognition.category?d.warmth:"",
                  fit:d.fit,recognition:null
                }))}>套用辨識結果</button>
              </div>}
              <QuickCut disabled={loading} onBusy={setLoading} source={originalPhoto}
                onApply={({image})=>useProcessedPhoto(image,true)}/>
              {reconstructionControls(true)}
              <RemoveBackground disabled={loading} source={originalPhoto}
                onApply={photo=>useProcessedPhoto(photo,true)}/>
              {(editDraft.photo || getItemById(editDraft.id)?.hasOriginalPhoto) &&
                <button disabled={loading} style={styles.btnGhost} onClick={async()=>{
                  try { const photo=await originalPhoto(); setEditDraft(d=>d && {...d,photo,reconstruction:"",generationError:""}); }
                  catch {alert("無法讀取原圖");}
                }}>還原原圖</button>}
              <div>
                <div style={{ fontSize: 12, fontWeight: 650, marginBottom: 4, color: "rgba(0,0,0,0.68)" }}>名稱</div>
                <input
                  style={{ ...styles.input, width: "100%" }}
                  value={editDraft.name}
                  onChange={(e) => setEditDraft({ ...editDraft, ...rename(editDraft,e.target.value),recognition:null })}
                  placeholder="單品名稱"
                />
              </div>

              <ItemFields value={editDraft} change={patch=>setEditDraft(d=>({...d,...applyFields(d,patch)}))}/>
              <div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 650, marginBottom: 4, color: "rgba(0,0,0,0.68)" }}>地點</div>
                  <select
                    style={{ ...styles.input, width: "100%" }}
                    value={editDraft.location}
                    onChange={(e) => setEditDraft({ ...editDraft, location: e.target.value })}
                  >
                    {["台北", "新竹", ...customCities.filter((c) => !["台北","新竹"].includes(c))].map((x) => (
                      <option key={x} value={x}>{x}</option>
                    ))}
                  </select>
                </div>
              </div>

              {layers[editDraft.category] && <label>冷熱天穿搭
                <select style={{...styles.input,width:"100%"}} value={editDraft.warmth}
                  onChange={e=>setEditDraft({...editDraft,warmth:e.target.value})}>
                  <option value="">依名稱、厚度與適溫判斷</option>
                  <option value="warm">{layers[editDraft.category]}</option>
                  <option value="light">{lightLayers[editDraft.category]}</option>
                </select>
              </label>}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 650, marginBottom: 4, color: "rgba(0,0,0,0.68)" }}>適溫最低</div>
                  <input
                    type="number"
                    style={{ ...styles.input, width: "100%" }}
                    value={editDraft.tempMin}
                    onChange={(e) => setEditDraft({ ...editDraft, tempMin: e.target.value })}
                  />
                </div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 650, marginBottom: 4, color: "rgba(0,0,0,0.68)" }}>適溫最高</div>
                  <input
                    type="number"
                    style={{ ...styles.input, width: "100%" }}
                    value={editDraft.tempMax}
                    onChange={(e) => setEditDraft({ ...editDraft, tempMax: e.target.value })}
                  />
                </div>
              </div>

              <button style={{ ...styles.btnPrimary, width: "100%" }} disabled={loading||editDraft.recognizing} onClick={saveEditItem}>
                ✓ 儲存修改
              </button>
            </div>
          </div>
        </div>
      )}

      {showMixOverlay && mixExplainResult && (
        <div style={{ position: "fixed", inset: 0, zIndex: 9500, background: "rgba(0,0,0,0.42)", display: "flex", alignItems: "flex-end", justifyContent: "center" }} onClick={() => setShowMixOverlay(false)}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 760, background: "#fff", borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, boxShadow: "0 -8px 30px rgba(0,0,0,0.18)" }}>
            <div style={{ width: 44, height: 4, borderRadius: 999, background: "rgba(0,0,0,0.12)", margin: "0 auto 10px" }} />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontWeight: 750, fontSize: 18 }}>自選搭配完整回饋</div>
                <div style={{ marginTop: 4, fontSize: 13, color: "rgba(0,0,0,0.55)" }}>{mixExplainResult.styleName || "自選搭配"} · 適合度 {Math.round((Number(mixExplainResult.compatibility || 0.7))*100)}%</div>
              </div>
              <button style={styles.btnGhost} onClick={() => setShowMixOverlay(false)}>關閉</button>
            </div>
            <div style={{ marginTop: 12, fontSize: 14, lineHeight: 1.6, color: "rgba(0,0,0,0.8)" }}>{mixExplainResult.summary}</div>
            {Array.isArray(mixExplainResult.goodPoints) && mixExplainResult.goodPoints.length ? <div style={{ marginTop: 12 }}><div style={{ fontWeight: 700, marginBottom: 6 }}>合適的地方</div><ul style={{ margin: 0, paddingLeft: 18 }}>{mixExplainResult.goodPoints.map((x, i) => <li key={i} style={{ marginBottom: 6 }}>{x}</li>)}</ul></div> : null}
            {Array.isArray(mixExplainResult.risks) && mixExplainResult.risks.length ? <div style={{ marginTop: 12 }}><div style={{ fontWeight: 700, marginBottom: 6 }}>需要注意</div><ul style={{ margin: 0, paddingLeft: 18 }}>{mixExplainResult.risks.map((x, i) => <li key={i} style={{ marginBottom: 6 }}>{x}</li>)}</ul></div> : null}
            {Array.isArray(mixExplainResult.tips) && mixExplainResult.tips.length ? <div style={{ marginTop: 12 }}><div style={{ fontWeight: 700, marginBottom: 6 }}>修正與加分建議</div><ul style={{ margin: 0, paddingLeft: 18 }}>{mixExplainResult.tips.map((x, i) => <li key={i} style={{ marginBottom: 6 }}>{x}</li>)}</ul></div> : null}
            <div style={{ marginTop: 14, display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button style={styles.btnPrimary} onClick={saveMixExplainToFavorite}>收藏這套</button>
            </div>
          </div>
        </div>
      )}

      {/* ================= 全螢幕大圖預覽 Modal ================= */}
      {fullViewMode && (
        <div 
          style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,0.85)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}
          onClick={() => setFullViewMode(null)}
        >
          <img 
            src={fullViewMode} 
            alt="full-res" 
            style={{ maxWidth: "100%", maxHeight: "100%", borderRadius: 16, objectFit: "contain", boxShadow: "0 10px 40px rgba(0,0,0,0.5)" }} 
          />
          <div style={{ position: "absolute", top: 20, right: 20, color: "white", fontWeight: "bold", cursor: "pointer", background: "rgba(255,255,255,0.2)", padding: "8px 16px", borderRadius: 20 }}>
            關閉大圖
          </div>
        </div>
      )}

    </div>
  </ErrorBoundary>
  );
}
function normalizeItem(item) {
  const it = item || {};
  const colors = (it.colors && typeof it.colors === "object") ? it.colors : {};
  const allowedCats = ["待分類","洋裝","上衣", "下著", "鞋子", "外套", "包包", "配件", "內著", "帽子", "飾品", "內搭"];
  const rawCat = it.category==="下身單品"?"下著":String(it.category || "上衣").trim();
  const normalizedCategory = allowedCats.includes(rawCat)
    ? rawCat
    : (/(褲|裙)/.test(rawCat) ? "下著"
      : /(鞋|靴)/.test(rawCat) ? "鞋子"
      : /(外套|夾克|大衣)/.test(rawCat) ? "外套"
      : /(帽)/.test(rawCat) ? "帽子"
      : /(包)/.test(rawCat) ? "包包"
      : /(飾|錶|戒|項鍊)/.test(rawCat) ? "飾品"
      : /(內搭|內著|發熱衣)/.test(rawCat) ? "內著"
      : "上衣");
  return {
    sleeve:String(it.sleeve||""),
    warmth:it.warmth || "",
    customRange:it.customRange===true,
    reconstruction:it.reconstruction||"",
    hasOriginalPhoto: it.hasOriginalPhoto === true,
    id: it.id || uid(),
    image: typeof it.image === "string" ? it.image : "",
    name: String(it.name || "未命名單品"),
    category: normalizedCategory,
    style: String(it.style || "極簡"),
    material: String(it.material || "未知"),
    fit: String(it.fit || "一般"),
    thickness: Number.isFinite(Number(it.thickness)) ? Number(it.thickness) : 3,
    temp: {
      min: Number.isFinite(Number(it?.temp?.min)) ? Number(it.temp.min) : 15,
      max: Number.isFinite(Number(it?.temp?.max)) ? Number(it.temp.max) : 25,
    },
    colors: {
      dominant: typeof colors.dominant === 'string' ? colors.dominant : "#888888",
      secondary: typeof colors.secondary === 'string' ? colors.secondary : "#CCCCCC",
    },
    notes: String(it.notes || ""),
    confidence: typeof it.confidence === 'number' ? it.confidence : 0.85,
    aiMeta: it.aiMeta || it._meta || null,
    location: normalizeCityName(it.location || "台北") || "台北",
    season: Array.isArray(it.season)?it.season.join("、"):String(it.season||"四季"),
    formality: it.formality || "休閒",
    typeCleared:!!it.typeCleared,
    subcategory: canonicalType(String(it.subcategory || "")),
    createdAt: Number.isFinite(Number(it.createdAt)) ? Number(it.createdAt) : Date.now(),
  };
}


