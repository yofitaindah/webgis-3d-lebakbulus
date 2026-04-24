require([
  "esri/config",
  "esri/Map",
  "esri/views/SceneView",
  "esri/layers/SceneLayer",
  "esri/widgets/LayerList",
  "esri/core/reactiveUtils",
  "esri/geometry/Point",
  "esri/geometry/SpatialReference",
], function (
  esriConfig,
  Map,
  SceneView,
  SceneLayer,
  LayerList,
  reactiveUtils,
  Point,
  SpatialReference
) {
  //Proxy: semua request ke Jakarta dialihkan lewat server lokal
  esriConfig.request.proxyUrl = "/arcgis-proxy";

  //server Jakarta sebagai trusted server
  esriConfig.request.trustedServers.push("tataruang.jakarta.go.id");

  //Timeout lebih panjang
  esriConfig.request.timeout = 60000;

  esriConfig.request.interceptors.push({
    urls: "https://tataruang.jakarta.go.id/portal/sharing/rest/portals/self",
    before(params) {
      // Alihkan URL ke endpoint lokal sebelum request dikirim
      params.url = `${window.location.origin}/portal-intercept/sharing/rest/portals/self`;
      if (params.requestOptions) {
        params.requestOptions.authMode = "anonymous";
        params.requestOptions.useFetch = true;
      }
      console.log("[esri] Redirecting /portals/self → local stub");
    },
  });

  esriConfig.request.interceptors.push({
    urls: "https://tataruang.jakarta.go.id/portal/sharing/rest",
    before(params) {
      if (params.requestOptions) {
        params.requestOptions.authMode = "anonymous";
        params.requestOptions.useFetch = true;
      }
    },
    error(err) {
      const url = err?.details?.url || err?.message || "";
      if (url.includes("portal/sharing")) {
        console.warn("[esri] Portal request blocked — running standalone.");
        return Promise.resolve({});
      }
      return Promise.reject(err);
    },
  });

  esriConfig.request.interceptors.push({
    urls: "https://tataruang.jakarta.go.id/server/rest",
    before(params) {
      if (params.requestOptions) {
        params.requestOptions.authMode = "anonymous";
        params.requestOptions.useFetch = true;
      }
    },
  });

  /* ============================================================
      KONFIGURASI
  ============================================================ */

  const CONFIG = {
    sceneLayers: [
      {
        url: "/arcgis-proxy/server/rest/services/Hosted/Lebak_Bulus_trial/SceneServer",
        originalUrl:
          "https://tataruang.jakarta.go.id/server/rest/services/Hosted/Lebak_Bulus_trial/SceneServer",
        title: "Bangunan 3D – Lebak Bulus",
        popupFields: [
          { key: "OID", label: "Object ID" },
          { key: "Name", label: "Nama Bangunan" },
          { key: "FolderPath", label: "Sumber Data" },
          { key: "SymbolID", label: "ID Simbol" },
          { key: "AltMode", label: "Mode Ketinggian" },
          { key: "Snippet", label: "Deskripsi Singkat" },
          { key: "PopupInfo", label: "Informasi Tambahan" },
        ],
      },
    ],

    camera: {
      position: {
        spatialReference: { wkid: 4326 },
        longitude: 106.7746,
        latitude: -6.2894,
        z: 800,
      },
      heading: 0,
      tilt: 45,
    },

    defaultBasemap: "satellite",

    genericFields: [
      { key: "NAME", label: "Nama" },
      { key: "HEIGHT", label: "Tinggi (m)" },
      { key: "FLOORS", label: "Lantai" },
    ],
  };

  /* ============================================================
      DOM Helpers
  ============================================================ */

  const $ = (id) => document.getElementById(id);

  function setProgress(pct) {
    const el = $("loading-fill");
    if (el) el.style.width = Math.min(pct, 100) + "%";
  }

  function hideOverlay() {
    const ol = $("loading-overlay");
    if (!ol) return;
    ol.classList.add("fade-out");
    setTimeout(() => ol.remove(), 600);
  }

  function setStatus(state, text) {
    const dot = $("status-dot");
    const txt = $("status-text");
    if (dot) dot.className = state;
    if (txt) txt.textContent = text;
  }

  function showBanner(type, html) {
    let b = $("app-banner");
    if (!b) {
      b = document.createElement("div");
      b.id = "app-banner";
      $("main-content").appendChild(b);
    }
    b.className = "banner banner-" + type;
    b.innerHTML =
      html +
      ' <span class="banner-close" onclick="this.parentElement.remove()">✕</span>';
    b.style.display = "flex";
  }

  setStatus("loading", "Menginisialisasi peta 3D…");
  setProgress(10);

  /* ============================================================
      Map & Layers
  ============================================================ */
  const map = new Map({
    basemap: CONFIG.defaultBasemap,
    ground: "world-elevation",
  });

  CONFIG.sceneLayers.forEach((cfg) => {
    const sl = new SceneLayer({
      url: cfg.url, // pakai proxy URL
      title: cfg.title,
      outFields: ["*"],
      popupEnabled: true,
      elevationInfo: { mode: "on-the-ground" },
    });

    // Simpan originalUrl di properti custom untuk lookup popup
    sl._originalUrl = cfg.originalUrl;

    map.add(sl);
    watchLayerLoad(sl, cfg);
  });

  const view = new SceneView({
    container: "scene-view",
    map: map,
    camera: CONFIG.camera,
    qualityProfile: "high",
    environment: {
      atmosphere: { quality: "high" },
      lighting: {
        directShadowsEnabled: true,
        ambientOcclusionEnabled: true,
      },
    },
    ui: { components: [] },
    popup: {
      defaultPopupTemplateEnabled: false,
      autoOpenEnabled: false,
    },
  });

  /* ============================================================
      Layer Load Watcher
  ============================================================ */
  async function watchLayerLoad(sl, cfg) {
    try {
      await sl.load();
      console.log(`[✓ Loaded] ${sl.title}`);
    } catch (err) {
      console.error(`[✗ Error] ${sl.title}:`, err);

      const isCors =
        err?.message?.toLowerCase().includes("cors") ||
        err?.message?.toLowerCase().includes("failed to fetch") ||
        err?.details?.httpStatus === 0;

      if (isCors) {
        showBanner(
          "error",
          `<strong>CORS Error:</strong> Proxy tidak berjalan? 
           Pastikan <code>node server.js</code> sudah dijalankan 
           dan akses via <code>http://localhost:3000</code>.`
        );
      } else {
        showBanner(
          "error",
          `<strong>Layer gagal dimuat:</strong> ${sl.title} — ${err.message}`
        );
      }
    }
  }

  /* ============================================================
      View Ready
  ============================================================ */
  view.when(() => {
    setProgress(60);
    setStatus("loading", "Merender objek 3D…");

    new LayerList({
      view,
      container: "layerlist-container",
    });

    reactiveUtils.watch(
      () => view.updating,
      (updating) => {
        if (!updating) {
          setProgress(100);
          setStatus("ready", "Sistem Siap");
          hideOverlay();
        }
      },
      { once: true }
    );
  });

  /* ============================================================
      Klik → Custom Popup
  ============================================================ */
  view.on("click", async (evt) => {
    const response = await view.hitTest(evt, {
      include: map.layers.filter((l) => l.type === "scene"),
    });

    const hits = response.results.filter(
      (r) => r.type === "graphic" && r.graphic?.attributes
    );

    if (hits.length > 0) {
      showPopup(hits[0].graphic.layer, hits[0].graphic.attributes);
    } else {
      hidePopup();
    }
  });

  //  UI: Popup
  function showPopup(layer, attrs) {
    const popup = $("feature-popup");
    if (!popup) return;

    $("popup-layer-badge").textContent = layer.title;

    const nameKeys = ["NAME", "Name", "name", "NAMOBJ", "OBJECTID"];
    const titleVal =
      nameKeys.map((k) => attrs[k]).find((v) => v) || "Informasi Bangunan";
    $("popup-title").textContent = titleVal;

    const body = $("popup-body");
    body.innerHTML = "";

    // Match popup fields berdasarkan originalUrl atau url
    const matchedCfg = CONFIG.sceneLayers.find(
      (l) => l.url === layer.url || l.originalUrl === layer._originalUrl
    );
    const displayFields = matchedCfg?.popupFields || CONFIG.genericFields;

    let hasAnyField = false;
    displayFields.forEach((f) => {
      if (attrs[f.key] != null && attrs[f.key] !== "") {
        hasAnyField = true;
        const row = document.createElement("div");
        row.className = "popup-row";
        row.innerHTML = `
          <span class="popup-key">${f.label}</span>
          <span class="popup-val">${attrs[f.key]}</span>`;
        body.appendChild(row);
      }
    });

    if (!hasAnyField) {
      body.innerHTML = `<p class="popup-empty">Tidak ada data tersedia.</p>`;
    }

    popup.classList.replace("popup-hidden", "popup-visible");
  }

  function hidePopup() {
    $("feature-popup")?.classList.replace("popup-visible", "popup-hidden");
  }

  /* ============================================================
      UI: Sidebar & Tools
  ============================================================ */

  // Tabs
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", function () {
      document
        .querySelectorAll(".tab, .tab-panel")
        .forEach((el) => el.classList.remove("active"));
      this.classList.add("active");
      $("tab-" + this.dataset.tab)?.classList.add("active");
    });
  });

  // Sidebar toggle
  $("btn-toggle-sidebar").addEventListener("click", () =>
    $("sidebar").classList.toggle("collapsed")
  );

  // Basemap switcher
  document.querySelectorAll(".bm-btn").forEach((btn) => {
    btn.addEventListener("click", function () {
      document
        .querySelectorAll(".bm-btn")
        .forEach((b) => b.classList.remove("active"));
      this.classList.add("active");
      map.basemap = this.dataset.bm;
    });
  });

  // Tool buttons
  $("tool-home").addEventListener("click", () => view.goTo(CONFIG.camera));
  $("btn-close-popup").addEventListener("click", hidePopup);

  // Tilt 2D/3D toggle
  let is2D = false;
  $("tool-tilt-up")?.addEventListener("click", () => {
    is2D = !is2D;
    view.goTo({ tilt: is2D ? 0 : 45 }, { duration: 600 });
    $("tool-tilt-up").classList.toggle("active", is2D);
  });

  // Sun Study
  const sunPanel = $("sun-panel");
  $("tool-shadow")?.addEventListener("click", () => {
    sunPanel?.classList.toggle("hidden");
    $("tool-shadow").classList.toggle("active");
  });

  $("sun-slider")?.addEventListener("input", function () {
    const hours = Math.floor(this.value);
    const mins = this.value % 1 === 0.5 ? "30" : "00";
    $("sun-time").textContent = `${String(hours).padStart(2, "0")}:${mins}`;

    // Update posisi matahari di view
    const now = new Date();
    now.setHours(hours, parseInt(mins), 0);
    view.environment.lighting.date = now;
  });

  // Measure distance (placeholder — bisa dikembangkan)
  $("tool-measure")?.addEventListener("click", () => {
    const mp = $("measure-panel");
    mp?.classList.toggle("hidden");
    $("tool-measure").classList.toggle("active");
    if (!mp?.classList.contains("hidden")) {
      $("measure-result").textContent = "";
      showBanner("info", "Klik dua titik di peta untuk mengukur jarak.");
    }
  });

  // Fullscreen
  $("btn-fullscreen")?.addEventListener("click", () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
    } else {
      document.exitFullscreen();
    }
  });

  // Koordinat mouse
  view.on("pointer-move", (evt) => {
    const pt = view.toMap({ x: evt.x, y: evt.y });
    if (pt) {
      $("coord-text").textContent = `${pt.latitude.toFixed(
        5
      )}°, ${pt.longitude.toFixed(5)}°`;
    }
  });
});
