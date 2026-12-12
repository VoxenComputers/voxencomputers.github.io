import componentsDB from "./market.json";
import panel from "./builder-panel.html?raw";
import "./builder.css";
const escapeMarkup = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );
export function mountBuilder(host, partId, connectedComponents, onEnquiry) {
  host.innerHTML = panel;
  const search = host.querySelector("#part-search");
  host.querySelector("#download-spec-btn").onclick = printSpecSheet;
  search.addEventListener("input", renderComponentList);

  function powerKnown() {
    return ["CPU", "GPU"].every((k) => currentBuild[k]?.compatibility.power);
  }
  const allComponents = connectedComponents ?? componentsDB;
  let currentBuild = {
    CPU: null,
    Motherboard: null,
    RAM: null,
    GPU: null,
    Storage: null,
    PSU: null,
    Cooling: null,
    Case: null,
  };

  const categories = [
    "CPU",
    "Motherboard",
    "RAM",
    "GPU",
    "Storage",
    "PSU",
    "Cooling",
    "Case",
  ];
  let activeTab = "CPU";
  let brandFilter = "All"; // Active brand filter
  let deliveryMode = "pickup"; // Added delivery option state

  let estimatedPower = 0; // global scope for print access

  // Utilities
  const formatPrice = (price) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
    }).format(price);

  const part = allComponents.find((item) => item.id === partId);
  if (part) activeTab = part.category;
  renderTabs();
  if (part) search.value = part.name;
  renderComponentList();
  renderBuildSummary();

  // Listen for delivery changes
  host.querySelectorAll('input[name="delivery"]').forEach((radio) => {
    radio.addEventListener("change", function () {
      deliveryMode = this.value;
      renderBuildSummary();
    });
  });

  function printSpecSheet() {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      alert("Please allow popups to generate the Print Spec Sheet.");
      return;
    }

    let html = `
    <html>
    <head>
        <title>Voxen Computers - Custom PC Spec Sheet</title>
        <style>
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #333; max-width: 800px; margin: 0 auto; padding: 40px; }
            h1 { color: #1e3a8a; text-align: center; border-bottom: 2px solid #1e3a8a; padding-bottom: 10px; margin-bottom: 5px; }
            .header-info { display: flex; justify-content: space-between; margin-bottom: 30px; font-size: 14px; color: #666; font-style: italic; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
            th, td { padding: 12px 15px; border-bottom: 1px solid #ddd; text-align: left; }
            th { background-color: #f8fafc; font-weight: bold; color: #1e3a8a; }
            .total-row { font-weight: bold; font-size: 18px; }
            .total-row td { border-top: 2px solid #1e3a8a; }
            .compatibility { background-color: #f0fdf4; border: 1px solid #bbf7d0; padding: 20px; border-radius: 8px; margin-bottom: 30px; }
            .compatibility h3 { color: #166534; margin-top: 0; margin-bottom: 10px; display: flex; align-items: center; gap: 8px; }
            .compatibility p { margin: 5px 0; }
            .footer { text-align: center; font-size: 12px; color: #999; margin-top: 50px; border-top: 1px solid #ddd; padding-top: 20px; }
        </style>
    </head>
    <body>
        <h1>Voxen Custom PC Spec Sheet</h1>
        <div class="header-info">
            <span>Date: ${new Date().toLocaleDateString()}</span>
            <span>Estimated Delivery: ${deliveryMode === "delivery" ? "Home Delivery" : "Store Pickup"}</span>
        </div>
        
        <table>
            <thead>
                <tr>
                    <th>Component Category</th>
                    <th>Selected Part</th>
                    <th style="text-align: right;">Price</th>
                </tr>
            </thead>
            <tbody>
    `;

    let total = 0;
    categories.forEach((cat) => {
      if (currentBuild[cat]) {
        html += `
                <tr>
                    <td><strong>${cat}</strong></td>
                    <td>${escapeMarkup(currentBuild[cat].name)}</td>
                    <td style="text-align: right;">${formatPrice(currentBuild[cat].price)}</td>
                </tr>
            `;
        total += currentBuild[cat].price;
      } else {
        html += `
                <tr>
                    <td><strong>${cat}</strong></td>
                    <td style="color: #ef4444;"><em>Not Selected</em></td>
                    <td style="text-align: right;">-</td>
                </tr>
            `;
      }
    });

    let extraShipping = deliveryMode === "delivery" ? 2850 : 0;
    let grandTotal = total + extraShipping;

    if (extraShipping > 0) {
      html += `
            <tr>
                <td><strong>Shipping</strong></td>
                <td>Home Delivery Charge</td>
                <td style="text-align: right;">${formatPrice(extraShipping)}</td>
            </tr>
        `;
    }

    html += `
            <tr class="total-row">
                <td colspan="2" style="text-align: right;">Grand Total:</td>
                <td style="text-align: right; color: #1e3a8a;">${formatPrice(grandTotal)}</td>
            </tr>
            </tbody>
        </table>
        
        <div class="compatibility">
            <h3><svg width="24" height="24" fill="none" stroke="#166534" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg> System Compatibility Summary</h3>
            
            
            <p style="margin-top: 15px; font-size: 13px;"><em>Retail estimates only. Confirm power, cooling, firmware and physical clearance with Voxen Computers.</em></p>
        </div>
        
        <div class="footer">
            <p>Generated securely by Voxen Computers Configurator</p>
            <p>Prices are subject to market changes. For final confirmation, please speak to your builder via WhatsApp.</p>
        </div>
        <script>
            window.onload = function() { 
                setTimeout(() => {
                    window.print();
                    // Optional: window.close() after printing
                }, 500);
            }
        </script>
    </body>
    </html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
  }

  function setBrandFilter(brand) {
    brandFilter = brand;
    renderComponentList();
  }

  function renderTabs() {
    search.value = "";

    const tabsContainer = host.querySelector("#" + "config-tabs");
    if (!tabsContainer) return;
    tabsContainer.innerHTML = "";

    categories.forEach((cat) => {
      const btn = document.createElement("button");
      const isActive = activeTab === cat;
      btn.className = `px-5 py-2 rounded-lg font-medium transition whitespace-nowrap text-sm ${isActive ? "bg-primary text-white" : "text-gray-400 hover:text-white hover:bg-slate-800"}`;

      // Check if item is selected for indicator
      if (currentBuild[cat]) {
        btn.innerHTML = `${cat} <span class="ml-1 text-green-400 text-xs">●</span>`;
      } else {
        btn.innerText = cat;
      }

      btn.onclick = () => {
        activeTab = cat;
        brandFilter = "All"; // Reset filter on tab change
        renderTabs();
        renderComponentList();
      };
      tabsContainer.appendChild(btn);
      if (cat === activeTab)
        tabsContainer.scrollLeft =
          btn.offsetLeft - tabsContainer.offsetLeft - 20;
    });
  }

  function getFilteredComponents() {
    let components = allComponents.filter((c) => c.category === activeTab);

    // Apply strict platform logic if activeTab depends on something
    if (activeTab === "Motherboard" && currentBuild["CPU"]) {
      components = components.filter(
        (c) =>
          c.compatibility.socket === currentBuild["CPU"].compatibility.socket,
      );
    }
    if (activeTab === "CPU" && currentBuild["Motherboard"]) {
      components = components.filter(
        (c) =>
          c.compatibility.socket ===
          currentBuild["Motherboard"].compatibility.socket,
      );
    }
    if (
      activeTab === "RAM" &&
      currentBuild["Motherboard"] &&
      currentBuild["Motherboard"].compatibility.ram_type
    ) {
      components = components.filter(
        (c) =>
          c.compatibility.ram_type ===
          currentBuild["Motherboard"].compatibility.ram_type,
      );
    }
    if (activeTab === "PSU" && powerKnown()) {
      let totalPower = 0;
      if (currentBuild["CPU"])
        totalPower += currentBuild["CPU"].compatibility.power || 0;
      if (currentBuild["GPU"])
        totalPower += currentBuild["GPU"].compatibility.power || 0;
      totalPower += 100;
      if (totalPower > 100) {
        components = components.filter(
          (c) => c.compatibility.wattage >= totalPower,
        );
      }
    }

    // Apply Brand Filter
    if (brandFilter !== "All") {
      components = components.filter(
        (c) =>
          (c.compatibility &&
            c.compatibility.platform === brandFilter &&
            activeTab !== "Motherboard") ||
          c.name.toUpperCase().includes(brandFilter.toUpperCase()),
      );
    }

    return components.filter((item) =>
      item.name.toLowerCase().includes(search.value.trim().toLowerCase()),
    );
  }

  function selectComponent(component) {
    currentBuild[component.category] = component;
    if (
      component.category === "Motherboard" &&
      currentBuild.RAM?.compatibility.ram_type !==
        component.compatibility.ram_type
    )
      currentBuild.RAM = null;

    // Strict Dependency Enforcement
    if (component.category === "CPU" && currentBuild["Motherboard"]) {
      if (
        currentBuild["Motherboard"].compatibility.socket !==
        component.compatibility.socket
      ) {
        currentBuild["Motherboard"] = null;
      }
    }
    if (component.category === "Motherboard" && currentBuild["CPU"]) {
      if (
        currentBuild["CPU"].compatibility.socket !==
        component.compatibility.socket
      ) {
        currentBuild["CPU"] = null;
      }
    }

    if (window.innerWidth < 1024) search.scrollIntoView({ block: "center" });
    // Auto-advance to next tab
    const currentIndex = categories.indexOf(activeTab);
    if (currentIndex < categories.length - 1) {
      activeTab = categories[currentIndex + 1];
      brandFilter = "All"; // reset filter when advancing
    }

    renderTabs();
    renderComponentList();
    renderBuildSummary();
  }

  function removeComponent(category) {
    currentBuild[category] = null;
    renderTabs();
    renderComponentList();
    renderBuildSummary();
  }

  function renderComponentList() {
    const listContainer = host.querySelector("#" + "component-list");
    const infoBar = host.querySelector("#" + "platform-info");
    const filtersContainer = host.querySelector("#" + "brand-filters");

    if (!listContainer) return;

    // --- Render Filters ---
    let availableBrands = ["AMD", "Intel"];
    if (activeTab === "Motherboard")
      availableBrands = ["ASUS", "Gigabyte", "MSI"];
    if (activeTab === "RAM")
      availableBrands = ["Corsair", "G.Skill", "Kingston", "TeamGroup"];
    if (activeTab === "Storage")
      availableBrands = ["ADATA", "Crucial", "Western Digital"];
    if (activeTab === "GPU")
      availableBrands = [
        "AMD",
        "Colorful",
        "Gigabyte",
        "NVIDIA",
        "PNY",
        "Sapphire",
      ];
    if (activeTab === "PSU")
      availableBrands = ["Cooler Master", "Corsair", "MSI", "Thermaltake"];
    if (activeTab === "Cooling")
      availableBrands = ["Cooler Master", "Deepcool", "MSI", "Thermaltake"];
    if (activeTab === "Case")
      availableBrands = ["ANTEC", "Cooler Master", "Thermaltake"];

    if (activeTab !== "CPU") {
      const items = allComponents.filter((c) => c.category === activeTab);
      availableBrands = [
        ...new Set(
          [...availableBrands, ...items.map((c) => c.name.split(" ")[0])].map(
            (b) => b.toUpperCase(),
          ),
        ),
      ]
        .filter(
          (b) =>
            /^[A-Z0-9. ]+$/.test(b) &&
            items.some((c) => c.name.toUpperCase().includes(b)),
        )
        .sort();
    }
    if (filtersContainer) {
      filtersContainer.className =
        "flex gap-2 flex-wrap items-center mt-2 sm:mt-0";
      let filterHtml = `<span class="hidden sm:inline text-gray-400 mr-1 text-xs">Filter by Brand:</span>`;
      filterHtml += `<button class="px-3 py-1 rounded text-xs border transition ${brandFilter === "All" ? "bg-primary text-white border-primary font-bold" : "border-slate-700 bg-slate-800 text-gray-400 hover:text-white hover:bg-slate-700"}" data-brand="All">All Brands</button>`;

      availableBrands.forEach((brand) => {
        filterHtml += `<button class="px-3 py-1 rounded text-xs border transition ${brandFilter === brand ? "bg-slate-600 border-slate-500 text-white font-bold" : "border-transparent bg-[rgba(255,255,255,0.05)] text-gray-400 hover:text-white hover:bg-slate-700"}" data-brand="${brand}">${brand}</button>`;
      });
      filtersContainer.innerHTML = filterHtml;
      filtersContainer.querySelectorAll("[data-brand]").forEach((button) => {
        button.onclick = () => setBrandFilter(button.dataset.brand);
      });
    }

    // --- Render Info Bar ---
    if (activeTab === "Motherboard" && currentBuild["CPU"]) {
      infoBar.innerHTML = `Selected Platform: <span class="text-[10px] uppercase border px-2 py-0.5 rounded ml-2 align-middle font-bold ${currentBuild["CPU"].compatibility.platform === "AMD" ? "border-red-900/50 text-red-500 bg-red-950/30" : "border-blue-900/50 text-blue-400 bg-blue-950/30"}">${currentBuild["CPU"].compatibility.platform} Platform</span> <span class="ml-2 text-xs text-gray-500">• Socket-matched motherboards shown</span>`;
    } else if (activeTab === "CPU" && currentBuild["Motherboard"]) {
      infoBar.innerHTML = `Selected Platform: <span class="text-[10px] uppercase border px-2 py-0.5 rounded ml-2 align-middle font-bold ${currentBuild["Motherboard"].compatibility.platform === "AMD" ? "border-red-900/50 text-red-500 bg-red-950/30" : "border-blue-900/50 text-blue-400 bg-blue-950/30"}">${currentBuild["Motherboard"].compatibility.platform} Platform</span> <span class="ml-2 text-xs text-gray-500">• Socket-matched CPUs shown</span>`;
    } else if (activeTab === "PSU" && powerKnown()) {
      let req =
        100 +
        (currentBuild["CPU"]?.compatibility.power || 0) +
        (currentBuild["GPU"]?.compatibility.power || 0);
      infoBar.innerHTML = `Estimated Power Draw: <span class="text-white bg-slate-700 px-2 py-1 rounded text-xs ml-2">${req}W</span> <span class="ml-2 text-xs text-gray-500">• Recommended PSUs shown</span>`;
    } else {
      infoBar.innerHTML = `Category: <span class="text-white font-semibold ml-1">${activeTab}</span>`;
    }

    // --- Render Components ---
    const components = getFilteredComponents();
    listContainer.innerHTML = "";

    if (components.length === 0) {
      listContainer.innerHTML = `<div class="bg-[rgba(255,255,255,0.02)] p-8 rounded-xl text-center text-gray-400">No components found for this category or filter.</div>`;
      return;
    }

    components.forEach((comp) => {
      const isSelected =
        currentBuild[activeTab] && currentBuild[activeTab].id === comp.id;
      const isAmd = comp.compatibility && comp.compatibility.platform === "AMD";
      const isIntel =
        comp.compatibility && comp.compatibility.platform === "Intel";

      let leftBorder = "border-slate-700"; // default
      if (isAmd) leftBorder = "border-l-red-600";
      else if (isIntel) leftBorder = "border-l-blue-600";

      const card = document.createElement("div");
      card.className = `p-4 rounded-xl flex flex-col sm:flex-row sm:items-center gap-4 transition border-y border-r border-l-[3px] ${leftBorder} ${isSelected ? "bg-slate-800 border-y-slate-600 border-r-slate-600" : "bg-[#15171a] border-y-transparent border-r-transparent hover:bg-slate-800 cursor-pointer"}`;

      if (!isSelected) {
        card.onclick = () => selectComponent(comp);
        card.tabIndex = 0;
        card.setAttribute("role", "button");
        card.onkeydown = (event) => {
          if (event.target === card && ["Enter", " "].includes(event.key)) {
            event.preventDefault();
            card.click();
          }
        };
      }

      let badgesHtml = "";
      if (comp.compatibility) {
        if (comp.compatibility.platform && activeTab === "GPU")
          badgesHtml += `<span class="bg-[#1f2023] text-xs px-2 py-1 rounded border border-slate-700 text-gray-300 font-semibold uppercase">${comp.compatibility.platform}</span>`;
        if (comp.compatibility.socket)
          badgesHtml += `<span class="bg-[#1f2023] text-xs px-2 py-1 rounded border border-slate-700 text-gray-300 font-semibold">${comp.compatibility.socket}</span>`;
        if (comp.compatibility.chipset)
          badgesHtml += `<span class="bg-[#1f2023] text-xs px-2 py-1 rounded border border-slate-700 text-gray-300 font-semibold">${comp.compatibility.chipset}</span>`;
        if (comp.compatibility.cores)
          badgesHtml += `<span class="bg-[#1f2023] text-xs px-2 py-1 rounded border border-slate-700 text-gray-300 font-semibold">${comp.compatibility.cores}</span>`;
        if (comp.compatibility.threads)
          badgesHtml += `<span class="bg-[#1f2023] text-xs px-2 py-1 rounded border border-slate-700 text-gray-300 font-semibold">${comp.compatibility.threads}</span>`;
        if (comp.compatibility.capacity)
          badgesHtml += `<span class="bg-[#1f2023] text-xs px-2 py-1 rounded border border-slate-700 text-gray-300 font-semibold">${comp.compatibility.capacity}</span>`;
        if (comp.compatibility.memory_type)
          badgesHtml += `<span class="bg-[#1f2023] text-xs px-2 py-1 rounded border border-slate-700 text-gray-300 font-semibold">${comp.compatibility.memory_type}</span>`;
        if (comp.compatibility.latency)
          badgesHtml += `<span class="bg-[#1f2023] text-xs px-2 py-1 rounded border border-slate-700 text-gray-300 font-semibold">${comp.compatibility.latency}</span>`;
        if (comp.compatibility.ram_type)
          badgesHtml += `<span class="bg-[#1f2023] text-xs px-2 py-1 rounded border border-slate-700 text-gray-300 font-semibold">${comp.compatibility.ram_type}</span>`;
        if (comp.compatibility.speed)
          badgesHtml += `<span class="bg-[#1f2023] text-xs px-2 py-1 rounded border border-slate-700 text-gray-300 font-semibold">${comp.compatibility.speed}</span>`;
        if (comp.compatibility.power)
          badgesHtml += `<span class="bg-[#2a1c13] text-orange-400 text-xs px-2 py-1 rounded border border-orange-900 border-opacity-50 font-semibold">TDP: ${comp.compatibility.power}W</span>`;

        if (comp.compatibility.interface)
          badgesHtml += `<span class="bg-[#1f2023] text-xs px-2 py-1 rounded border border-slate-700 text-gray-300 font-semibold">${comp.compatibility.interface}</span>`;
        if (comp.compatibility.speed_mbps)
          badgesHtml += `<span class="bg-[#1f2023] text-xs px-2 py-1 rounded border border-slate-700 text-gray-300 font-semibold">${comp.compatibility.speed_mbps}</span>`;

        if (comp.compatibility.efficiency)
          badgesHtml += `<span class="bg-[#1f2023] text-xs px-2 py-1 rounded border border-slate-700 text-gray-300 font-semibold">${comp.compatibility.efficiency}</span>`;
        if (comp.compatibility.modularity)
          badgesHtml += `<span class="bg-[#1f2023] text-xs px-2 py-1 rounded border border-slate-700 text-gray-300 font-semibold">${comp.compatibility.modularity}</span>`;
        if (comp.compatibility.power_w)
          badgesHtml += `<span class="bg-[#2a1c13] text-orange-400 text-xs px-2 py-1 rounded border border-orange-900 border-opacity-50 font-semibold">${comp.compatibility.power_w}</span>`;

        if (comp.compatibility.cooling_type)
          badgesHtml += `<span class="bg-[#1f2023] text-xs px-2 py-1 rounded border border-slate-700 text-gray-300 font-semibold">${comp.compatibility.cooling_type}</span>`;
        if (comp.compatibility.size)
          badgesHtml += `<span class="bg-[#1f2023] text-xs px-2 py-1 rounded border border-slate-700 text-gray-300 font-semibold">${comp.compatibility.size}</span>`;
        if (comp.compatibility.tdp_max)
          badgesHtml += `<span class="bg-[#1a2e4a] text-blue-400 text-xs px-2 py-1 rounded border border-blue-900 border-opacity-50 font-semibold">${comp.compatibility.tdp_max}</span>`;

        if (comp.compatibility.form_factor)
          badgesHtml += `<span class="bg-[#1f2023] text-xs px-2 py-1 rounded border border-slate-700 text-gray-300 font-semibold">${comp.compatibility.form_factor}</span>`;
        if (comp.compatibility.color)
          badgesHtml += `<span class="bg-[#1f2023] text-xs px-2 py-1 rounded border border-slate-700 text-gray-300 font-semibold">${comp.compatibility.color}</span>`;
        if (comp.compatibility.panel)
          badgesHtml += `<span class="bg-[#1f2023] text-xs px-2 py-1 rounded border border-slate-700 text-gray-300 font-semibold">${comp.compatibility.panel}</span>`;
      }

      let platformBadge = "";
      if (activeTab === "CPU" || activeTab === "Motherboard") {
        if (isAmd) {
          platformBadge = `<span class="ml-3 text-[10px] uppercase border border-red-900/50 text-red-500 bg-red-950/30 px-2 py-0.5 rounded align-middle font-bold tracking-wider">AMD Platform</span>`;
        } else if (isIntel) {
          platformBadge = `<span class="ml-3 text-[10px] uppercase border border-blue-900/50 text-blue-400 bg-blue-950/30 px-2 py-0.5 rounded align-middle font-bold tracking-wider">Intel Platform</span>`;
        }
      }

      // Show motherboard brand or CPU platform based on category
      let brandSubtitle = "";
      if (
        activeTab === "Motherboard" ||
        activeTab === "GPU" ||
        activeTab === "Storage" ||
        activeTab === "PSU" ||
        activeTab === "Cooling" ||
        activeTab === "Case"
      ) {
        if (
          comp.name.toUpperCase().includes("MSI") ||
          comp.name.toUpperCase().includes("MAG")
        )
          brandSubtitle = "MSI";
        else if (comp.name.toUpperCase().includes("ASUS"))
          brandSubtitle = "ASUS";
        else if (comp.name.toUpperCase().includes("AORUS"))
          brandSubtitle = "Gigabyte"; // Support for Aorus
        else if (comp.name.toUpperCase().includes("GIGABYTE"))
          brandSubtitle = "Gigabyte";
        else if (comp.name.toUpperCase().includes("COLORFUL"))
          brandSubtitle = "Colorful";
        else if (comp.name.toUpperCase().includes("PNY")) brandSubtitle = "PNY";
        else if (comp.name.toUpperCase().includes("SAPHIRE"))
          brandSubtitle = "Sapphire";
        else if (comp.name.toUpperCase().includes("ASROCK"))
          brandSubtitle = "ASRock";
        else if (
          comp.name.toUpperCase().includes("ACER PREDATOR") ||
          comp.name.toUpperCase().includes("ADATA")
        )
          brandSubtitle = "ADATA";
        else if (
          comp.name.toUpperCase().includes("WD BLACK") ||
          comp.name.toUpperCase().includes("WESTERN DIGITAL")
        )
          brandSubtitle = "Western Digital";
        else if (comp.name.toUpperCase().includes("CRUCIAL"))
          brandSubtitle = "Crucial";
        else if (
          comp.name.toUpperCase().includes("CORSAIR") ||
          comp.name.toUpperCase().includes("RM850E")
        )
          brandSubtitle = "Corsair";
        else if (
          comp.name.toUpperCase().includes("COOLER MASTER") ||
          comp.name.toUpperCase().includes("MASTERLIQUID")
        )
          brandSubtitle = "Cooler Master";
        else if (
          comp.name.toUpperCase().includes("THERMALTAKE") ||
          comp.name.toUpperCase().includes("TH360")
        )
          brandSubtitle = "Thermaltake";
        else if (comp.name.toUpperCase().includes("DEEPCOOL"))
          brandSubtitle = "Deepcool";
        else if (comp.name.toUpperCase().includes("ANTEC"))
          brandSubtitle = "ANTEC";
        else if (comp.compatibility.platform)
          brandSubtitle = comp.compatibility.platform;
      } else {
        brandSubtitle = isAmd ? "AMD" : isIntel ? "Intel" : comp.category;
      }

      card.innerHTML = `
            <div class="bg-white p-2 rounded-xl shrink-0 w-24 h-24 sm:w-[90px] sm:h-[90px] flex items-center justify-center mx-auto sm:mx-0">
                <img loading="lazy" src="${escapeMarkup(comp.image_url)}" alt="${escapeMarkup(comp.name)}" class="max-w-full max-h-full object-contain">
            </div>
            <div class="flex-1 min-w-0 text-center sm:text-left mt-3 sm:mt-0">
                <h3 class="font-bold text-lg leading-tight text-white inline-block align-middle">${escapeMarkup(comp.name)}</h3>
                ${platformBadge}
                ${comp.specs ? '<p class="text-gray-300 text-sm">' + escapeMarkup(comp.specs) + "</p>" : ""}
                ${comp.description ? '<p class="text-gray-400 text-sm">' + escapeMarkup(comp.description) + "</p>" : ""}
                <div class="text-gray-400 text-xs mt-1 mb-2">${escapeMarkup(brandSubtitle)}</div>
                <div class="flex flex-wrap justify-center sm:justify-start gap-2 mb-1">
                    ${badgesHtml}
                </div>
            </div>
            <div class="text-right flex flex-col items-center sm:items-end gap-2 shrink-0 sm:ml-4 mt-3 sm:mt-0">
                ${comp.originalPrice > comp.price ? `<del class="builder-reference-price" title="Reference price">${formatPrice(comp.originalPrice)}</del>` : ""}
                <span class="text-xl font-bold text-[#3B82F6]">${formatPrice(comp.price)}</span>
                ${
                  isSelected
                    ? `<button class="text-red-400 text-sm hover:text-red-300 px-3 py-1 bg-red-900/30 rounded border border-red-800/50" data-remove>Remove</button>`
                    : ""
                }
            </div>
        `;
      const remove = card.querySelector("[data-remove]");
      if (remove) remove.onclick = () => removeComponent(comp.category);
      const picture = card.querySelector("img");
      picture.onerror = () => {
        picture.onerror = null;
        if (comp.photos.length) picture.src = comp.photos[0];
      };
      picture.style.cursor = "zoom-in";
      picture.onclick = (event) => {
        event.stopPropagation();
        openGallery(comp);
      };
      listContainer.appendChild(card);
    });
  }

  function renderBuildSummary() {
    const summaryContainer = host.querySelector("#" + "build-summary");
    const buildTotalEl = host.querySelector("#" + "build-total");
    const grandTotalEl = host.querySelector("#" + "grand-total");
    const mobileGrandTotalEl = host.querySelector("#" + "mobile-grand-total");
    const alertBox = host.querySelector("#" + "compatibility-alert");
    const successBox = host.querySelector("#" + "compatibility-success");
    const requiredBox = host.querySelector("#" + "required-components-box");
    const missingBadges = host.querySelector("#" + "missing-badges");
    const missingBtn = host.querySelector("#" + "missing-btn");
    const checkoutBtn = host.querySelector("#" + "checkout-btn");
    const estimatedPowerEl = host.querySelector("#" + "estimated-power");
    const recommendedPsuEl = host.querySelector("#" + "recommended-psu");

    let total = 0;
    let missing = [];

    // Optional container validation to support both old structure and new structure (for safe backward compat)
    if (summaryContainer) {
      summaryContainer.innerHTML = "";
    }

    estimatedPower = 0; // use global var

    categories.forEach((cat, index) => {
      const item = currentBuild[cat];

      if (item) {
        total += item.price;
        if (item.compatibility && item.compatibility.power) {
          estimatedPower += item.compatibility.power;
        }
      } else {
        missing.push(cat);
      }

      if (summaryContainer) {
        const row = document.createElement("div");
        if (item) {
          row.className = `p-3 rounded-lg border transition duration-300 border-slate-700 bg-[rgba(255,255,255,0.02)]`;
          row.innerHTML = `
                    <div class="flex justify-between text-sm mb-1">
                        <span class="text-gray-400">${cat}</span>
                        <span class="text-green-400 text-xs">✓ Selected</span>
                    </div>
                    <div class="flex justify-between items-start gap-4">
                        <span class="font-medium text-sm text-white line-clamp-2">${escapeMarkup(item.name)}</span>
                        <span class="text-slate-300 whitespace-nowrap text-sm">${formatPrice(item.price)}</span>
                    </div>
                `;
        } else {
          row.className = `group p-3 rounded-lg border border-dashed transition duration-300 cursor-pointer border-slate-700 bg-transparent hover:bg-slate-800 hover:border-slate-500`;
          row.onclick = () => {
            activeTab = cat;
            brandFilter = "All";
            renderTabs();
            renderComponentList();
          };
          row.innerHTML = `
                    <div class="flex justify-between items-center mb-1">
                        <span class="text-gray-500 group-hover:text-gray-300 transition-colors">${cat}</span>
                        <span class="text-[#ca8a04] text-[10px] uppercase font-semibold px-2 py-0.5 rounded bg-amber-950/20 border border-amber-900/50">Required</span>
                    </div>
                    <div class="text-xs text-slate-600 group-hover:text-slate-400 transition-colors">Please select a component</div>
                `;
        }
        summaryContainer.appendChild(row);
      }
    });

    let extraShipping = deliveryMode === "delivery" ? 2850 : 0;
    let grandTotal = total + extraShipping;

    const formattedTotal = formatPrice(total);
    const formattedGrand = formatPrice(grandTotal);

    if (buildTotalEl) buildTotalEl.innerText = formattedTotal;
    if (grandTotalEl) grandTotalEl.innerText = formattedGrand;
    if (mobileGrandTotalEl) mobileGrandTotalEl.innerText = formattedGrand;

    // Power estimations
    let recPsuRange = estimatedPower > 0 ? estimatedPower + 175 : 0; // Avg 150-200, used 175
    if (estimatedPowerEl)
      estimatedPowerEl.innerText = powerKnown()
        ? estimatedPower + "W"
        : "Check";
    if (recommendedPsuEl)
      recommendedPsuEl.innerText = powerKnown() ? recPsuRange + "W+" : "Check";

    if (missing.length > 0) {
      // Show "Required Components Missing" box with badges
      if (requiredBox) {
        requiredBox.classList.remove("hidden");
      }
      if (missingBadges) {
        missingBadges.innerHTML = missing
          .map(
            (cat) =>
              `<span class="text-xs font-semibold px-3 py-1 rounded-full bg-[rgba(133,77,14,0.25)] text-yellow-500 border border-yellow-700/50">${cat}</span>`,
          )
          .join("");
      }
      if (alertBox) {
        alertBox.classList.remove("hidden");
        alertBox.innerHTML = `Missing: ${missing.join(", ")}. Please select them.`;
      }
      if (successBox) successBox.classList.add("hidden");

      if (missingBtn) {
        missingBtn.classList.remove("hidden");
        missingBtn.innerText = `${missing.length} required components missing`;
        missingBtn.onclick = () => {
          activeTab = missing[0];
          renderTabs();
          renderComponentList();
        };
      }
      if (checkoutBtn) {
        checkoutBtn.disabled = true;
        checkoutBtn.classList.add("opacity-50", "cursor-not-allowed");
      }
    } else {
      // Hide the required components box and show success
      if (requiredBox) requiredBox.classList.add("hidden");
      if (alertBox) alertBox.classList.add("hidden");
      if (successBox) successBox.classList.remove("hidden");

      if (missingBtn) missingBtn.classList.add("hidden");

      if (checkoutBtn) {
        checkoutBtn.disabled = false;
        checkoutBtn.classList.remove("opacity-50", "cursor-not-allowed");
        checkoutBtn.innerHTML = `<svg class="w-5 h-5 flex-shrink-0 inline-block -mt-1 mr-1" fill="currentColor" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z"/></svg> Speak to Builder`;
        if (onEnquiry) checkoutBtn.textContent = "Continue to enquiry";
        checkoutBtn.onclick = () => {
          if (onEnquiry) {
            onEnquiry(
              Object.values(currentBuild)
                .filter(Boolean)
                .map((part) => ({ id: part.id, qty: 1 })),
            );
            return;
          }
          let text =
            "Hi Voxen Computers, I'm interested in this custom build:\n\n";
          categories.forEach((cat) => {
            if (currentBuild[cat]) {
              text += `${cat}: ${currentBuild[cat].name} (${formatPrice(currentBuild[cat].price)})\n`;
            }
          });
          text += `\nDelivery Mode: ${deliveryMode === "delivery" ? "Home Delivery (Toll included)" : "Store Pickup"}`;
          text += `\nBuild Value: ${formatPrice(total)}`;
          text += `\nGrand Total: ${formatPrice(grandTotal)}`;
          const url = `https://wa.me/918849993205?text=${encodeURIComponent(text)}`;
          window.open(url, "_blank");
        };
      }
    }
  }

  function openGallery(comp) {
    const dialog = document.createElement("dialog");
    dialog.className =
      "m-auto rounded-xl p-4 max-w-[92vw] backdrop:bg-black/75";
    const image = new Image();
    image.className = "w-[560px] max-w-full h-[52vh] object-contain";
    image.alt = comp.name;
    image.src = comp.photos[0] || comp.image_url;
    image.onerror = () => {
      image.onerror = null;
      image.src = comp.image_url;
    };
    const close = document.createElement("button");
    close.textContent = "Close ×";
    close.onclick = () => dialog.close();
    dialog.append(close, image);
    const row = document.createElement("div");
    row.className = "flex gap-2 overflow-auto max-w-[80vw]";
    for (const [index, url] of comp.photos.entries()) {
      const btn = document.createElement("button");
      btn.textContent = String(index + 1);
      btn.setAttribute("aria-label", "Image " + (index + 1));
      btn.className = "p-3 rounded bg-slate-100 hover:bg-blue-200";
      btn.onclick = () => (image.src = url);
      row.append(btn);
    }
    dialog.append(row);
    document.body.append(dialog);
    dialog.onclose = () => dialog.remove();
    dialog.showModal();
  }
}
